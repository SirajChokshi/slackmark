import * as stylex from "@stylexjs/stylex";
import { useEffect, useId, useRef, type ChangeEvent, type ReactElement } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import {
  isValidIanaTimeZone,
  isValidSlackDate,
  isValidSlackTime,
  isValidSlackTimestamp,
} from "../date-time.js";
import { CalendarDaysIcon, ChevronDownIcon, EllipsisIcon, ImageIcon } from "../icons.js";
import {
  discriminator,
  fallbackLabel,
  IMAGE_FALLBACK_LABEL,
  imageAccessibleName,
  isOptionalString,
  isRecord,
} from "../runtime.js";
import type { UnknownRecord } from "../runtime.js";
import { safeHref, safeImageSrc } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  ButtonElementData,
  ImageElementData,
  InteractiveElementData,
  OptionData,
} from "../types.js";
import { RichText } from "../text/RichText.js";

const INTERACTIVE_ELEMENT_TYPES = {
  button: true,
  channels_select: true,
  checkboxes: true,
  conversations_select: true,
  datepicker: true,
  datetimepicker: true,
  email_text_input: true,
  external_select: true,
  file_input: true,
  image: true,
  multi_channels_select: true,
  multi_conversations_select: true,
  multi_external_select: true,
  multi_static_select: true,
  multi_users_select: true,
  number_input: true,
  overflow: true,
  plain_text_input: true,
  radio_buttons: true,
  rich_text_input: true,
  static_select: true,
  timepicker: true,
  url_text_input: true,
  users_select: true,
  workflow_button: true,
} as const satisfies Readonly<Record<InteractiveElementData["type"], true>>;

function isKnownInteractiveElement(element: unknown): element is InteractiveElementData {
  const type = discriminator(element);
  return type !== undefined && Object.hasOwn(INTERACTIVE_ELEMENT_TYPES, type);
}

function imageSource(element: ImageElementData): string | undefined {
  if (!isRecord(element)) {
    return undefined;
  }
  if ("image_url" in element) {
    return typeof element.image_url === "string" ? element.image_url : undefined;
  }
  const slackFile: unknown = element.slack_file;
  if (isRecord(slackFile) && typeof slackFile["url"] === "string") {
    return slackFile["url"];
  }
  return undefined;
}

/**
 * Render-path guards. Strict Slack-limit validation lives in validation.ts
 * as a standalone API and no longer runs during render (matching every
 * other component): each leaf gates only the fields it dereferences so
 * malformed runtime payloads degrade to <UnhandledElement /> instead of
 * crashing, while merely over-limit payloads still render.
 */
function isPlainTextObject(value: unknown): boolean {
  return isRecord(value) && typeof value["text"] === "string";
}

function isRenderableOption(value: unknown): boolean {
  return (
    isRecord(value) &&
    isPlainTextObject(value["text"]) &&
    isOptionalString(value["value"]) &&
    (value["description"] === undefined || isPlainTextObject(value["description"]))
  );
}

function isOptionList(value: unknown): boolean {
  return Array.isArray(value) && value.every(isRenderableOption);
}

function isStringList(value: unknown): boolean {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function hasRenderableButtonText(element: unknown): boolean {
  return isRecord(element) && isPlainTextObject(element["text"]);
}

function isRenderableButton(element: unknown): boolean {
  return (
    isRecord(element) &&
    hasRenderableButtonText(element) &&
    isOptionalString(element["action_id"]) &&
    isOptionalString(element["accessibility_label"]) &&
    isOptionalString(element["url"]) &&
    isOptionalString(element["value"])
  );
}

/** Checkboxes read initial_options; radio buttons read initial_option — mirror that split. */
function isRenderableChoiceGroup(element: unknown): boolean {
  if (
    !isRecord(element) ||
    !isOptionalString(element["action_id"]) ||
    !isOptionList(element["options"])
  ) {
    return false;
  }
  return discriminator(element) === "checkboxes"
    ? element["initial_options"] === undefined || isOptionList(element["initial_options"])
    : element["initial_option"] === undefined || isRenderableOption(element["initial_option"]);
}

/** All select variants render placeholder.text as the label when placeholder is set. */
function hasRenderablePlaceholder(element: UnknownRecord): boolean {
  return element["placeholder"] === undefined || isPlainTextObject(element["placeholder"]);
}

function hasRenderableStaticOptions(element: UnknownRecord): boolean {
  const optionGroups = element["option_groups"];
  return (
    (element["options"] === undefined || isOptionList(element["options"])) &&
    (optionGroups === undefined ||
      (Array.isArray(optionGroups) &&
        optionGroups.every((group) => isRecord(group) && isOptionList(group["options"]))))
  );
}

/**
 * Gate only the fields the matching select render branch dereferences; the
 * default arm doubles as the type pin that keeps the exhaustive select
 * switch unreachable for junk.
 */
function isRenderableSelect(element: unknown): boolean {
  if (
    !isRecord(element) ||
    !isOptionalString(element["action_id"]) ||
    !hasRenderablePlaceholder(element)
  ) {
    return false;
  }
  switch (discriminator(element) ?? "") {
    case "static_select":
      return (
        hasRenderableStaticOptions(element) &&
        (element["initial_option"] === undefined || isRenderableOption(element["initial_option"]))
      );
    case "multi_static_select":
      return (
        hasRenderableStaticOptions(element) &&
        (element["initial_options"] === undefined || isOptionList(element["initial_options"]))
      );
    case "external_select":
      return (
        element["initial_option"] === undefined || isRenderableOption(element["initial_option"])
      );
    case "multi_external_select":
      return element["initial_options"] === undefined || isOptionList(element["initial_options"]);
    case "users_select":
      return isOptionalString(element["initial_user"]);
    case "multi_users_select":
      return element["initial_users"] === undefined || isStringList(element["initial_users"]);
    case "channels_select":
      return isOptionalString(element["initial_channel"]);
    case "multi_channels_select":
      return element["initial_channels"] === undefined || isStringList(element["initial_channels"]);
    case "conversations_select":
      return isOptionalString(element["initial_conversation"]);
    case "multi_conversations_select":
      return (
        element["initial_conversations"] === undefined ||
        isStringList(element["initial_conversations"])
      );
    default:
      return false;
  }
}

/**
 * Gate only the fields the matching input branch dereferences; the default
 * arm doubles as the type pin that keeps the exhaustive input switch
 * unreachable for junk.
 */
function isRenderableInput(element: unknown): boolean {
  if (!isRecord(element) || !isOptionalString(element["action_id"])) {
    return false;
  }
  switch (discriminator(element) ?? "") {
    case "plain_text_input":
    case "email_text_input":
    case "url_text_input":
    case "number_input":
      return hasRenderablePlaceholder(element);
    case "datepicker":
      return element["initial_date"] === undefined || isValidSlackDate(element["initial_date"]);
    case "file_input":
      return element["filetypes"] === undefined || isStringList(element["filetypes"]);
    case "timepicker":
      return (
        (element["initial_time"] === undefined || isValidSlackTime(element["initial_time"])) &&
        (element["timezone"] === undefined || isValidIanaTimeZone(element["timezone"]))
      );
    case "datetimepicker":
      return (
        element["initial_date_time"] === undefined ||
        isValidSlackTimestamp(element["initial_date_time"])
      );
    case "rich_text_input":
      return true;
    default:
      return false;
  }
}

function numberInputBound(value: unknown): string | number | undefined {
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function textInputInitialValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function UnhandledElement(props: {
  readonly as?: "div" | "span" | undefined;
  readonly category?: string | undefined;
  readonly className?: string | undefined;
  readonly element: unknown;
}): ReactElement {
  const { as: Element = "span", category = "Block Kit element", className, element } = props;
  const sx = stylex.props(styles.unhandled);
  const imageName = imageAccessibleName(element);
  return (
    <Element
      {...sx}
      aria-label={imageName}
      className={joinClassNames(sx.className, className)}
      data-unhandled-element={discriminator(element) ?? "unknown"}
      role={imageName === undefined ? undefined : "img"}
    >
      {imageName ?? fallbackLabel(element, category)}
    </Element>
  );
}

export interface ImageElementProps {
  readonly className?: string | undefined;
  readonly element: ImageElementData;
  readonly variant?: "accessory" | "cardHero" | "cardIcon" | "context" | undefined;
}

export function ImageElement({ className, element, variant }: ImageElementProps): ReactElement {
  const sx = stylex.props(
    styles.image,
    variant === "accessory" && styles.accessoryImage,
    variant === "cardHero" && styles.cardHero,
    variant === "cardIcon" && styles.cardIcon,
    variant === "context" && styles.contextImage,
  );
  const value: unknown = element;
  const altText = imageAccessibleName(value) ?? IMAGE_FALLBACK_LABEL;
  const source = safeImageSrc(imageSource(element));
  if (source === undefined) {
    const placeholderSx = stylex.props(
      styles.image,
      styles.imagePlaceholder,
      variant === "accessory" && styles.accessoryImage,
      variant === "cardHero" && styles.cardHero,
      variant === "cardIcon" && styles.cardIcon,
      variant === "context" && styles.contextImage,
    );
    return (
      <div
        {...placeholderSx}
        aria-label={altText}
        className={joinClassNames(placeholderSx.className, className)}
        role="img"
      >
        <ImageIcon size={variant === "context" ? 14 : 28} />
      </div>
    );
  }
  return (
    <img {...sx} alt={altText} className={joinClassNames(sx.className, className)} src={source} />
  );
}

interface ActionElementProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
}

export interface ButtonElementProps extends ActionElementProps {
  readonly element: ButtonElementData;
}

export function ButtonElement({ blockId, className, element }: ButtonElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRenderableButton(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(
    styles.button,
    element.style === "primary" && styles.buttonPrimary,
    element.style === "danger" && styles.buttonDanger,
  );
  const action = (): void => {
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        ...(blockId === undefined ? {} : { blockId }),
        ...(element.value === undefined ? {} : { value: element.value }),
      });
    }
  };
  const href = safeHref(element.url);
  if (href !== undefined) {
    return (
      <a
        {...sx}
        aria-label={element.accessibility_label}
        className={joinClassNames(sx.className, className)}
        href={href}
        onClick={action}
        rel="noreferrer"
      >
        {element.text.text}
      </a>
    );
  }
  return (
    <button
      {...sx}
      aria-label={element.accessibility_label}
      className={joinClassNames(sx.className, className)}
      onClick={action}
      type="button"
    >
      {element.text.text}
    </button>
  );
}

type OverflowElementData = Extract<InteractiveElementData, { readonly type: "overflow" }>;

export interface OverflowElementProps extends ActionElementProps {
  readonly element: OverflowElementData;
}

export function OverflowElement({
  blockId,
  className,
  element,
}: OverflowElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRecord(element) || !isOptionalString(element["action_id"])) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(styles.button, styles.overflowButton);
  return (
    <button
      {...sx}
      aria-label="More options"
      className={joinClassNames(sx.className, className)}
      onClick={() => {
        if (element.action_id !== undefined) {
          onAction?.({
            actionId: element.action_id,
            type: element.type,
            ...(blockId === undefined ? {} : { blockId }),
          });
        }
      }}
      type="button"
    >
      {/* Overflow dots measured 3px wide on a 12px span (Builder capture) —
          the 16px ellipsis glyph reproduces both. */}
      <EllipsisIcon size={16} />
    </button>
  );
}

function optionValue(option: OptionData, index: number): string {
  return option.value ?? `${option.text.text}-${String(index)}`;
}

function isSelected(option: OptionData, selected: readonly OptionData[] | undefined): boolean {
  return (
    selected?.some(
      (candidate) => candidate.value === option.value && candidate.text.text === option.text.text,
    ) ?? false
  );
}

interface ChoiceGroupProps extends ActionElementProps {
  readonly element: Extract<
    InteractiveElementData,
    { readonly type: "checkboxes" | "radio_buttons" }
  >;
}

export function ChoiceGroup({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
}: ChoiceGroupProps): ReactElement {
  const { onAction } = useBlockKitContext();
  // Radio exclusivity is DOM-scoped by `name`. action_id is optional and only
  // unique within one block, so a per-instance id is the only value that both
  // groups unnamed radios and keeps same-action_id groups in different blocks
  // from capturing each other's selection.
  const groupName = useId();
  if (!isRenderableChoiceGroup(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(styles.choiceGroup);
  const selected =
    element.type === "checkboxes"
      ? element.initial_options
      : element.initial_option === undefined
        ? undefined
        : [element.initial_option];

  return (
    <fieldset
      {...sx}
      aria-labelledby={ariaLabelledBy}
      className={joinClassNames(sx.className, className)}
      data-element-type={element.type}
    >
      {element.options.map((option, index) => {
        const value = optionValue(option, index);
        return (
          <label {...stylex.props(styles.choice)} key={value}>
            <input
              defaultChecked={isSelected(option, selected)}
              name={groupName}
              onChange={(event) => {
                if (element.action_id !== undefined) {
                  const values =
                    element.type === "checkboxes"
                      ? Array.from(
                          event.currentTarget
                            .closest("fieldset")
                            ?.querySelectorAll<HTMLInputElement>(
                              'input[type="checkbox"]:checked',
                            ) ?? [],
                          (input) => input.value,
                        )
                      : undefined;
                  onAction?.({
                    actionId: element.action_id,
                    type: element.type,
                    ...(blockId === undefined ? {} : { blockId }),
                    ...(values === undefined ? { value } : { values }),
                  });
                }
              }}
              type={element.type === "checkboxes" ? "checkbox" : "radio"}
              value={value}
            />
            <span>
              {option.text.text}
              {option.description === undefined ? null : (
                <span {...stylex.props(styles.smallText)}> {option.description.text}</span>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function selectionOptions(
  element: Extract<
    InteractiveElementData,
    { readonly type: "multi_static_select" | "static_select" }
  >,
): readonly OptionData[] {
  if (element.options !== undefined) {
    return element.options;
  }
  return element.option_groups?.flatMap((group) => group.options) ?? [];
}

interface SelectChoice {
  readonly label: string;
  readonly value: string;
}

type SelectElementData = Extract<
  InteractiveElementData,
  {
    readonly type:
      | "channels_select"
      | "conversations_select"
      | "external_select"
      | "multi_channels_select"
      | "multi_conversations_select"
      | "multi_external_select"
      | "multi_static_select"
      | "multi_users_select"
      | "static_select"
      | "users_select";
  }
>;

function optionChoices(options: readonly OptionData[]): readonly SelectChoice[] {
  return options.map((option, index) => ({
    label: option.text.text,
    value: optionValue(option, index),
  }));
}

function identifierChoices(identifiers: readonly string[]): readonly SelectChoice[] {
  return identifiers.map((identifier) => ({
    label: identifier,
    value: identifier,
  }));
}

function selectedOptionValues(
  options: readonly OptionData[],
  selected: readonly OptionData[] | undefined,
): readonly string[] {
  return options.flatMap((option, index) =>
    isSelected(option, selected) ? [optionValue(option, index)] : [],
  );
}

function selectLabel(element: SelectElementData): string {
  if ("placeholder" in element && element.placeholder !== undefined) {
    return element.placeholder.text;
  }
  switch (element.type) {
    case "users_select":
    case "multi_users_select":
      return "Select people";
    case "channels_select":
    case "multi_channels_select":
      return "Select channels";
    case "conversations_select":
    case "multi_conversations_select":
      return "Select conversations";
    case "external_select":
    case "multi_external_select":
    case "multi_static_select":
    case "static_select":
      return "Select an option";
  }
  return assertNever(element);
}

interface SelectRenderModel {
  readonly choices: readonly SelectChoice[];
  readonly initialValues: readonly string[];
  readonly label: string;
  readonly multiple: boolean;
}

/**
 * Choices, initial values, and multi vs single in one exhaustive switch.
 * Replaces selectChoices + initialSelectValues + type.startsWith("multi_").
 * Label still comes from selectLabel (placeholder, then type defaults).
 */
function selectRenderModel(element: SelectElementData): SelectRenderModel {
  const label = selectLabel(element);
  switch (element.type) {
    case "static_select": {
      const options = selectionOptions(element);
      return {
        choices: optionChoices(options),
        initialValues: selectedOptionValues(
          options,
          element.initial_option === undefined ? undefined : [element.initial_option],
        ),
        label,
        multiple: false,
      };
    }
    case "multi_static_select": {
      const options = selectionOptions(element);
      return {
        choices: optionChoices(options),
        initialValues: selectedOptionValues(options, element.initial_options),
        label,
        multiple: true,
      };
    }
    case "external_select": {
      const choices =
        element.initial_option === undefined ? [] : optionChoices([element.initial_option]);
      return {
        choices,
        initialValues: choices.map((choice) => choice.value),
        label,
        multiple: false,
      };
    }
    case "multi_external_select": {
      const choices = optionChoices(element.initial_options ?? []);
      return {
        choices,
        initialValues: choices.map((choice) => choice.value),
        label,
        multiple: true,
      };
    }
    case "users_select": {
      const initialValues = element.initial_user === undefined ? [] : [element.initial_user];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: false,
      };
    }
    case "multi_users_select": {
      const initialValues = element.initial_users ?? [];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: true,
      };
    }
    case "channels_select": {
      const initialValues = element.initial_channel === undefined ? [] : [element.initial_channel];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: false,
      };
    }
    case "multi_channels_select": {
      const initialValues = element.initial_channels ?? [];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: true,
      };
    }
    case "conversations_select": {
      const initialValues =
        element.initial_conversation === undefined ? [] : [element.initial_conversation];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: false,
      };
    }
    case "multi_conversations_select": {
      const initialValues = element.initial_conversations ?? [];
      return {
        choices: identifierChoices(initialValues),
        initialValues,
        label,
        multiple: true,
      };
    }
  }
  return assertNever(element);
}

export interface SelectElementProps extends ActionElementProps {
  readonly element: SelectElementData;
}

export function SelectElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
}: SelectElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRenderableSelect(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const { choices, initialValues, label, multiple } = selectRenderModel(element);
  const onChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    if (element.action_id !== undefined) {
      const values = Array.from(event.currentTarget.selectedOptions, (option) => option.value);
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        ...(blockId === undefined ? {} : { blockId }),
        ...(multiple ? { values } : { value: event.currentTarget.value }),
      });
    }
  };

  const options = (
    <>
      <option disabled value="">
        {label}
      </option>
      {choices.length === 0 ? (
        <option value="preview">Preview option</option>
      ) : (
        choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))
      )}
    </>
  );
  if (multiple) {
    // Multi selects render as a native listbox, which has no dropdown arrow.
    const sx = stylex.props(styles.select, styles.selectMulti);
    return (
      <select
        {...sx}
        aria-label={label}
        aria-labelledby={ariaLabelledBy}
        className={joinClassNames(sx.className, className)}
        defaultValue={initialValues}
        multiple
        onChange={onChange}
      >
        {options}
      </select>
    );
  }
  // appearance: none strips the native arrow, so single selects draw the
  // chevron Slack shows (Builder capture: 10×6px ink at the inline end).
  const wrapSx = stylex.props(styles.selectWrap);
  return (
    <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
      <select
        {...stylex.props(
          styles.select,
          styles.selectSingle,
          initialValues.length === 0 && styles.selectPlaceholder,
        )}
        aria-label={label}
        aria-labelledby={ariaLabelledBy}
        defaultValue={initialValues[0] ?? ""}
        onChange={onChange}
      >
        {options}
      </select>
      <span {...stylex.props(styles.selectChevron)} aria-hidden="true">
        <ChevronDownIcon size={18} />
      </span>
    </span>
  );
}

type InputElementData = Extract<
  InteractiveElementData,
  {
    readonly type:
      | "datepicker"
      | "datetimepicker"
      | "email_text_input"
      | "file_input"
      | "number_input"
      | "plain_text_input"
      | "rich_text_input"
      | "timepicker"
      | "url_text_input";
  }
>;

export interface InputElementProps extends ActionElementProps {
  readonly element: InputElementData;
  readonly path?: string | undefined;
}

function padDateTimePart(value: number): string {
  return String(value).padStart(2, "0");
}

function datePickerLabel(value: string | undefined): string {
  if (value === undefined) {
    return "Select a date";
  }
  return `${value.slice(5, 7)}/${value.slice(8, 10)}/${value.slice(0, 4)}`;
}

function localDateTimeValue(timestamp: unknown): string | undefined {
  if (!isValidSlackTimestamp(timestamp)) {
    return undefined;
  }
  const date = new Date(timestamp * 1000);
  // datetime-local semantics are local wall time: Slack's initial_date_time is
  // an absolute instant, so the control must show the viewer's local fields.
  // (Rich-text date TEXT stays UTC for SSR determinism; this input must not.)
  return `${String(date.getFullYear())}-${padDateTimePart(
    date.getMonth() + 1,
  )}-${padDateTimePart(date.getDate())}T${padDateTimePart(
    date.getHours(),
  )}:${padDateTimePart(date.getMinutes())}`;
}

interface DateTimeInputProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className: string | undefined;
  readonly initialDateTime: unknown;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

function DateTimeInput({
  "aria-labelledby": ariaLabelledBy,
  className,
  initialDateTime,
  onChange,
}: DateTimeInputProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const defaultValue = localDateTimeValue(initialDateTime);

  useEffect(() => {
    const input = inputRef.current;
    if (input === null) {
      return;
    }
    const viewerLocalValue = localDateTimeValue(initialDateTime) ?? "";
    input.defaultValue = viewerLocalValue;
    input.value = viewerLocalValue;
  }, [initialDateTime]);

  const sx = stylex.props(styles.input);
  return (
    <input
      {...sx}
      aria-label="Select a date and time"
      aria-labelledby={ariaLabelledBy}
      className={joinClassNames(sx.className, className)}
      defaultValue={defaultValue}
      onChange={onChange}
      ref={inputRef}
      suppressHydrationWarning
      type="datetime-local"
    />
  );
}

export function InputElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  path = "element",
}: InputElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRenderableInput(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(styles.input);
  const emit = (value: string): void => {
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        value,
        ...(blockId === undefined ? {} : { blockId }),
      });
    }
  };
  const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    emit(event.currentTarget.value);
  };

  switch (element.type) {
    case "plain_text_input": {
      const minLength =
        typeof element.min_length === "number" && Number.isFinite(element.min_length)
          ? element.min_length
          : undefined;
      const maxLength =
        typeof element.max_length === "number" && Number.isFinite(element.max_length)
          ? element.max_length
          : undefined;
      return element.multiline === true ? (
        <textarea
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={textInputInitialValue(element.initial_value)}
          maxLength={maxLength}
          minLength={minLength}
          onChange={onChange}
          placeholder={element.placeholder?.text}
          rows={4}
        />
      ) : (
        <input
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={textInputInitialValue(element.initial_value)}
          maxLength={maxLength}
          minLength={minLength}
          onChange={onChange}
          placeholder={element.placeholder?.text}
          type="text"
        />
      );
    }
    case "email_text_input":
    case "url_text_input":
      return (
        <input
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={textInputInitialValue(element.initial_value)}
          onChange={onChange}
          placeholder={element.placeholder?.text}
          type={element.type === "email_text_input" ? "email" : "url"}
        />
      );
    case "number_input":
      return (
        <input
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={textInputInitialValue(element.initial_value)}
          max={numberInputBound(element.max_value)}
          min={numberInputBound(element.min_value)}
          onChange={onChange}
          placeholder={element.placeholder?.text}
          step={element.is_decimal_allowed === true ? "any" : 1}
          type="number"
        />
      );
    case "datepicker": {
      const pickerSx = stylex.props(styles.button, styles.picker);
      return (
        <button
          {...pickerSx}
          aria-label="Select a date"
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(pickerSx.className, className)}
          onClick={() => {
            emit(element.initial_date ?? "");
          }}
          type="button"
        >
          {/* Builder capture: calendar ink 12×12, chevron ink 9×6. */}
          <span {...stylex.props(styles.pickerIcon)} aria-hidden="true">
            <CalendarDaysIcon size={16} />
          </span>
          {datePickerLabel(element.initial_date)}
          <span {...stylex.props(styles.pickerChevron)} aria-hidden="true">
            <ChevronDownIcon size={16} />
          </span>
        </button>
      );
    }
    case "datetimepicker":
      return (
        <DateTimeInput
          aria-labelledby={ariaLabelledBy}
          className={className}
          initialDateTime={element.initial_date_time}
          onChange={onChange}
        />
      );
    case "timepicker":
      return (
        <input
          {...sx}
          aria-label="Select a time"
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={element.initial_time}
          onChange={onChange}
          type="time"
        />
      );
    case "file_input":
      return (
        <input
          {...sx}
          aria-labelledby={ariaLabelledBy}
          accept={element.filetypes?.map((type) => `.${type}`).join(",")}
          className={joinClassNames(sx.className, className)}
          multiple={(element.max_files ?? 10) > 1}
          onChange={(event) => {
            emit(event.currentTarget.files?.[0]?.name ?? "");
          }}
          type="file"
        />
      );
    case "rich_text_input":
      return (
        <div
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          contentEditable
          onInput={(event) => {
            emit(event.currentTarget.textContent ?? "");
          }}
          role="textbox"
          suppressContentEditableWarning
        >
          {element.initial_value === undefined ? null : (
            <RichText block={element.initial_value} path={`${path}.initial_value`} />
          )}
        </div>
      );
  }
  return assertNever(element);
}

export interface InteractiveElementProps extends ActionElementProps {
  readonly element: unknown;
  readonly path?: string | undefined;
}

export function InteractiveElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  path = "element",
}: InteractiveElementProps): ReactElement {
  if (!isKnownInteractiveElement(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  switch (element.type) {
    case "image":
      return <ImageElement className={className} element={element} />;
    case "button":
      return <ButtonElement blockId={blockId} className={className} element={element} />;
    case "checkboxes":
    case "radio_buttons":
      return (
        <ChoiceGroup
          aria-labelledby={ariaLabelledBy}
          blockId={blockId}
          className={className}
          element={element}
        />
      );
    case "overflow":
      return <OverflowElement blockId={blockId} className={className} element={element} />;
    case "channels_select":
    case "conversations_select":
    case "external_select":
    case "multi_channels_select":
    case "multi_conversations_select":
    case "multi_external_select":
    case "multi_static_select":
    case "multi_users_select":
    case "static_select":
    case "users_select":
      return (
        <SelectElement
          aria-labelledby={ariaLabelledBy}
          blockId={blockId}
          className={className}
          element={element}
        />
      );
    case "datepicker":
    case "datetimepicker":
    case "email_text_input":
    case "file_input":
    case "number_input":
    case "plain_text_input":
    case "rich_text_input":
    case "timepicker":
    case "url_text_input":
      return (
        <InputElement
          aria-labelledby={ariaLabelledBy}
          blockId={blockId}
          className={className}
          element={element}
          path={path}
        />
      );
    case "workflow_button": {
      if (!hasRenderableButtonText(element)) {
        return <UnhandledElement className={className} element={element} />;
      }
      const sx = stylex.props(styles.button);
      return (
        <button {...sx} className={joinClassNames(sx.className, className)} type="button">
          {element.text.text}
        </button>
      );
    }
  }
  return assertNever(element);
}
