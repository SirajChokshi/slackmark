import * as stylex from "@stylexjs/stylex";
import {
  Fragment,
  useEffect,
  useId,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactElement,
  type ReactEventHandler,
  type RefCallback,
} from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import {
  isValidIanaTimeZone,
  isValidSlackDate,
  isValidSlackTime,
  isValidSlackTimestamp,
} from "../date-time.js";
import {
  BoldIcon,
  CalendarIcon,
  ChevronDownIcon,
  ClockIcon,
  CodeBlockIcon,
  CodeIcon,
  EllipsisIcon,
  FormattingIcon,
  type IconProps,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  MailIcon,
  SmileIcon,
  StrikethroughIcon,
  TextQuoteIcon,
  UnderlineIcon,
  UploadIcon,
  XIcon,
} from "../icons.js";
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
  BlockKitSurface,
  ButtonElementData,
  ImageElementData,
  InteractiveElementData,
  OptionData,
} from "../types.js";
import { Mrkdwn } from "../text/Mrkdwn.js";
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

export function imageSource(element: ImageElementData): string | undefined {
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
  /** Receives the rendered `<img>` (not the sourceless placeholder). */
  readonly imgRef?: RefCallback<HTMLImageElement> | undefined;
  readonly onLoad?: ReactEventHandler<HTMLImageElement> | undefined;
  /** Data-driven geometry (e.g. a measured preview box) that tokens cannot express. */
  readonly style?: CSSProperties | undefined;
  readonly variant?:
    | "accessory"
    | "block"
    | "cardHero"
    | "cardIcon"
    | "context"
    | "contextCompact"
    | undefined;
}

export function ImageElement({
  className,
  element,
  imgRef,
  onLoad,
  style,
  variant,
}: ImageElementProps): ReactElement {
  const sx = stylex.props(
    styles.image,
    variant === "block" && styles.imageBlockImage,
    variant === "accessory" && styles.accessoryImage,
    variant === "cardHero" && styles.cardHero,
    variant === "cardIcon" && styles.cardIcon,
    (variant === "context" || variant === "contextCompact") && styles.contextImage,
    variant === "contextCompact" && styles.contextImageModal,
  );
  const value: unknown = element;
  const altText = imageAccessibleName(value) ?? IMAGE_FALLBACK_LABEL;
  const source = safeImageSrc(imageSource(element));
  if (source === undefined) {
    const placeholderSx = stylex.props(
      styles.image,
      styles.imagePlaceholder,
      variant === "block" && styles.imageBlockImage,
      variant === "accessory" && styles.accessoryImage,
      variant === "cardHero" && styles.cardHero,
      variant === "cardIcon" && styles.cardIcon,
      (variant === "context" || variant === "contextCompact") && styles.contextImage,
      variant === "contextCompact" && styles.contextImageModal,
    );
    return (
      <div
        {...placeholderSx}
        aria-label={altText}
        className={joinClassNames(placeholderSx.className, className)}
        role="img"
      >
        <ImageIcon size={variant === "context" || variant === "contextCompact" ? 14 : 28} />
      </div>
    );
  }
  return (
    <img
      {...sx}
      alt={altText}
      className={joinClassNames(sx.className, className)}
      onLoad={onLoad}
      ref={imgRef}
      src={source}
      style={style}
    />
  );
}

interface ActionElementProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly blockId?: string | undefined;
  readonly className?: string | undefined;
}

export interface ButtonElementProps extends ActionElementProps {
  /** Card actions drop the 56px width floor (measured in the Builder). */
  readonly compact?: boolean | undefined;
  readonly element: ButtonElementData;
  /** Stretch to the host cell (Slack's modal actions grid). */
  readonly fill?: boolean | undefined;
  readonly placement?: ElementPlacement | undefined;
  readonly size?: ControlSize | undefined;
}

export function ButtonElement({
  blockId,
  className,
  compact = false,
  element,
  fill = false,
  placement = "actions",
  size = "small",
}: ButtonElementProps): ReactElement {
  const { onAction, surface } = useBlockKitContext();
  if (!isRenderableButton(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(
    styles.button,
    size === "medium" && styles.buttonMedium,
    element.style === "primary" && styles.buttonPrimary,
    element.style === "danger" && styles.buttonDanger,
    compact && styles.buttonCompact,
    // Modal section accessories keep the small button on a 120px floor.
    surface === "modal" && placement === "accessory" && styles.buttonAccessoryModal,
    fill && styles.controlFill,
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
  readonly fill?: boolean | undefined;
  readonly size?: ControlSize | undefined;
}

export function OverflowElement({
  blockId,
  className,
  element,
  fill = false,
  size = "small",
}: OverflowElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRecord(element) || !isOptionalString(element["action_id"])) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(
    styles.button,
    size === "medium" && styles.buttonMedium,
    styles.overflowButton,
    size === "medium" && styles.overflowButtonMedium,
    fill && styles.controlFill,
  );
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
          the 16px ellipsis glyph reproduces both; medium buttons carry Slack's
          15px glyph, drawn at 18px. */}
      <EllipsisIcon size={size === "medium" ? 18 : 16} />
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
        const indicatorSx = stylex.props(
          element.type === "checkboxes" ? styles.choiceCheckbox : styles.choiceRadio,
        );
        return (
          <label {...stylex.props(styles.choice)} key={value}>
            <input
              {...indicatorSx}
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
            <span {...stylex.props(styles.choiceText)}>
              {discriminator(option.text) === "mrkdwn" ? (
                <Mrkdwn inline text={option.text.text} />
              ) : (
                option.text.text
              )}
              {option.description === undefined ? null : (
                <span
                  {...stylex.props(
                    styles.choiceDescription,
                    element.type === "radio_buttons" && styles.choiceDescriptionRadio,
                  )}
                >
                  {option.description.text}
                </span>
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

/** Where the element is mounted; Slack sizes controls differently per host block. */
type ElementPlacement = "accessory" | "actions" | "input";

/**
 * Slack's two control sizes (measured 2026-09-06): messages render "small"
 * 28px controls everywhere, the home tab renders "medium" 36px controls
 * everywhere, and modals render medium controls in input blocks but small
 * ones in actions blocks and section accessories.
 */
type ControlSize = "medium" | "small";

function controlSize(surface: BlockKitSurface, placement: ElementPlacement): ControlSize {
  switch (surface) {
    case "home":
      return "medium";
    case "modal":
      return placement === "input" ? "medium" : "small";
    case "message":
      return "small";
  }
  return assertNever(surface);
}

export interface SelectElementProps extends ActionElementProps {
  readonly element: SelectElementData;
  readonly fill?: boolean | undefined;
  readonly placement?: ElementPlacement | undefined;
  readonly size?: ControlSize | undefined;
}

const PREVIEW_CHOICE: SelectChoice = { label: "Preview option", value: "preview" };

function selectedLabels(
  choices: readonly SelectChoice[],
  selected: readonly string[],
): readonly SelectChoice[] {
  return choices.filter((choice) => selected.includes(choice.value));
}

/**
 * Slack paints selects as a styled face (value text, chevron, tokens) over a
 * hidden text input. The renderer keeps a real `<select>` for semantics and
 * `onAction`, but paints it fully transparent on top of an aria-hidden face
 * that reproduces the Builder's boxes (measured 2026-09-05, light and dark):
 *
 * - single select: 190x28 pill in actions/accessories, full width in input
 *   blocks; 13px value on a 19.5px line, 20px caret slot at the inline end.
 * - multi select in an input block: 36px field with a 15px placeholder, or
 *   29px option tokens with a remove glyph, separated by no-break spaces.
 * - multi select as a section accessory: outline button reading the
 *   placeholder or "N selected".
 *
 * The transparent `<select>` still owns focus (its `:focus-visible` ring is
 * the visible one) and the native dropdown for single selects; multi selects
 * ignore the pointer because Slack opens a popover the preview does not
 * emulate, but stay keyboard-operable.
 */
export function SelectElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  fill = false,
  placement = "actions",
  size = "small",
}: SelectElementProps): ReactElement {
  const { onAction, surface } = useBlockKitContext();
  const [pickedValues, setPickedValues] = useState<readonly string[] | undefined>(undefined);
  if (!isRenderableSelect(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const { choices, initialValues, label, multiple } = selectRenderModel(element);
  const selectedValues = pickedValues ?? initialValues;
  const onChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    const values = Array.from(event.currentTarget.selectedOptions, (option) => option.value);
    setPickedValues(values);
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        ...(blockId === undefined ? {} : { blockId }),
        ...(multiple ? { values } : { value: event.currentTarget.value }),
      });
    }
  };

  // Workspace-backed selects have no options until Slack resolves them; the
  // preview offers one stand-in so the control stays operable.
  const effectiveChoices = choices.length === 0 ? [PREVIEW_CHOICE] : choices;
  const options = (
    <>
      <option disabled value="">
        {label}
      </option>
      {effectiveChoices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </>
  );
  const selectedChoices = selectedLabels(effectiveChoices, selectedValues);

  if (multiple) {
    const tokens = placement === "input";
    const wrapSx = stylex.props(
      styles.selectWrap,
      tokens ? styles.selectWrapFull : styles.selectWrapAuto,
    );
    const faceSx = tokens
      ? stylex.props(styles.multiField, selectedChoices.length > 0 && styles.multiFieldWithTokens)
      : stylex.props(styles.button, styles.multiSummaryButton);
    return (
      <span
        {...wrapSx}
        className={joinClassNames(wrapSx.className, className)}
        data-select={element.type}
      >
        <span {...faceSx} data-select-face>
          {/* The listbox is opacity 0 (its selection highlight cannot be
              painted transparent), so the face draws the ring on focus. */}
          <select
            {...stylex.props(styles.selectNative, styles.selectNativeMulti)}
            aria-label={label}
            aria-labelledby={ariaLabelledBy}
            defaultValue={initialValues}
            multiple
            onChange={onChange}
          >
            {options}
          </select>
          {tokens ? (
            selectedChoices.length === 0 ? (
              <span {...stylex.props(styles.multiPlaceholder)} aria-hidden="true" data-select-value>
                {label}
              </span>
            ) : (
              <span {...stylex.props(styles.multiTokenRow)} aria-hidden="true">
                {selectedChoices.map((choice) => (
                  <Fragment key={choice.value}>
                    <span {...stylex.props(styles.multiToken)}>
                      <span {...stylex.props(styles.multiTokenLabel)}>{choice.label}</span>
                      <span {...stylex.props(styles.multiTokenRemove)}>
                        <XIcon size={18} />
                      </span>
                    </span>
                    {"\u00A0"}
                  </Fragment>
                ))}
              </span>
            )
          ) : (
            <span aria-hidden="true" data-select-value>
              {selectedChoices.length === 0 ? label : `${String(selectedChoices.length)} selected`}
            </span>
          )}
        </span>
      </span>
    );
  }

  const selectedChoice = selectedChoices[0];
  const medium = size === "medium";
  const wrapSx = stylex.props(
    styles.selectWrap,
    (fill || placement === "input") && styles.selectWrapFull,
    // Modal section accessories widen the pill to 195px (measured 2026-09-06).
    surface === "modal" && placement === "accessory" && styles.selectWrapModalAccessory,
  );
  return (
    <span
      {...wrapSx}
      className={joinClassNames(wrapSx.className, className)}
      data-select={element.type}
    >
      <span
        {...stylex.props(styles.selectFace, medium && styles.selectFaceMedium)}
        data-select-face
      >
        <select
          {...stylex.props(styles.selectNative)}
          aria-label={label}
          aria-labelledby={ariaLabelledBy}
          defaultValue={initialValues[0] ?? ""}
          onChange={onChange}
        >
          {options}
        </select>
        <span
          {...stylex.props(
            styles.selectValue,
            medium && styles.selectValueMedium,
            selectedChoice === undefined && styles.selectPlaceholder,
            selectedChoice === undefined && medium && styles.selectPlaceholderMedium,
          )}
          aria-hidden="true"
          data-select-value
        >
          {selectedChoice === undefined ? label : selectedChoice.label}
        </span>
        <span {...stylex.props(styles.selectChevron)} aria-hidden="true">
          <ChevronDownIcon size={16} />
        </span>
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
  readonly fill?: boolean | undefined;
  readonly path?: string | undefined;
  readonly placement?: ElementPlacement | undefined;
  readonly size?: ControlSize | undefined;
}

function datePickerLabel(value: string): string {
  return `${value.slice(5, 7)}/${value.slice(8, 10)}/${value.slice(0, 4)}`;
}

function timePickerLabel(value: string): string {
  const hours = Number(value.slice(0, 2));
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12)}:${value.slice(3, 5)} ${suffix}`;
}

function ordinalSuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return "th";
  }
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

/**
 * Slack labels the datetimepicker's zone with Rails-style names for the
 * mainland US zones ("Pacific Time (US and Canada)"); other zones fall back
 * to the CLDR generic name.
 */
const SLACK_TIME_ZONE_LABELS: Readonly<Record<string, string>> = {
  UTC: "Monrovia, Reykjavik",
  "America/Chicago": "Central Time (US and Canada)",
  "America/Denver": "Mountain Time (US and Canada)",
  "America/Los_Angeles": "Pacific Time (US and Canada)",
  "America/New_York": "Eastern Time (US and Canada)",
};

function timeZoneLabel(zone: string): string {
  const mapped = SLACK_TIME_ZONE_LABELS[zone];
  if (mapped !== undefined) {
    return mapped;
  }
  const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
    .formatToParts(new Date(0))
    .find((candidate) => candidate.type === "timeZoneName");
  return part?.value ?? zone;
}

function dateTimePickerLabels(timestamp: number, zone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    hour: "numeric",
    hour12: true,
    minute: "2-digit",
    month: "long",
    timeZone: zone,
    year: "numeric",
  }).formatToParts(new Date(timestamp * 1000));
  const partValue = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";
  const day = Number(partValue("day"));
  return {
    date: `${partValue("month")} ${String(day)}${ordinalSuffix(day)}, ${partValue("year")}`,
    time: `${partValue("hour")}:${partValue("minute")} ${partValue("dayPeriod")}`,
  };
}

interface DateTimePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className: string | undefined;
  readonly initialDateTime: number | undefined;
  readonly onSelect: (value: string) => void;
  /** Input blocks stretch the row to the block; the date pill then fills its column. */
  readonly stretch: boolean;
}

/**
 * Builder golden (choices-pickers): two 229x36 pills (date, time) and a
 * "Time zone: ..." note that hangs under the time pill and wraps at its
 * width. initial_date_time is an absolute instant, so labels show the
 * viewer's zone. SSR and the first client render both use the UTC sentinel
 * (hydration must match), then the effect swaps in the viewer's zone; a
 * live-zone fallback would make the pre- and post-effect renders identical
 * and leave the suppressed server text unpatched.
 */
function DateTimePicker({
  "aria-labelledby": ariaLabelledBy,
  className,
  initialDateTime,
  onSelect,
  stretch,
}: DateTimePickerProps): ReactElement {
  const [zone, setZone] = useState("UTC");
  useEffect(() => {
    setZone(new Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);
  const labels =
    initialDateTime === undefined
      ? { date: "Select a date", time: "Select a time" }
      : dateTimePickerLabels(initialDateTime, zone);
  const value = initialDateTime === undefined ? "" : String(initialDateTime);
  const rowSx = stylex.props(styles.dateTimeRow, stretch && styles.dateTimeRowFull);
  return (
    <span
      {...rowSx}
      aria-labelledby={ariaLabelledBy}
      className={joinClassNames(rowSx.className, className)}
      role="group"
    >
      <span {...stylex.props(styles.dateTimeColumn)}>
        <button
          {...stylex.props(
            styles.button,
            styles.picker,
            styles.pickerLarge,
            styles.dateTimeDateField,
            stretch && styles.controlFill,
          )}
          aria-label="Select a date"
          onClick={() => {
            onSelect(value);
          }}
          suppressHydrationWarning
          type="button"
        >
          <span {...stylex.props(styles.pickerIcon, styles.pickerIconLarge)} aria-hidden="true">
            <CalendarIcon size={15} />
          </span>
          <span
            {...stylex.props(
              styles.pickerLabel,
              styles.pickerLabelDate,
              initialDateTime === undefined && styles.pickerPlaceholder,
            )}
          >
            {labels.date}
          </span>
          <span
            {...stylex.props(styles.pickerChevron, styles.pickerChevronLarge)}
            aria-hidden="true"
          >
            <ChevronDownIcon size={16} />
          </span>
        </button>
      </span>
      <span {...stylex.props(styles.dateTimeColumn)}>
        <button
          {...stylex.props(
            styles.button,
            styles.picker,
            styles.pickerLarge,
            styles.pickerLargeTime,
          )}
          aria-label="Select a time"
          onClick={() => {
            onSelect(value);
          }}
          suppressHydrationWarning
          type="button"
        >
          <span {...stylex.props(styles.pickerIcon, styles.pickerIconLarge)} aria-hidden="true">
            <ClockIcon size={15} />
          </span>
          <span
            {...stylex.props(
              styles.pickerLabel,
              styles.pickerLabelDate,
              initialDateTime === undefined && styles.pickerPlaceholder,
            )}
          >
            {labels.time}
          </span>
          <span
            {...stylex.props(styles.pickerChevron, styles.pickerChevronLargeTime)}
            aria-hidden="true"
          >
            <ChevronDownIcon size={16} />
          </span>
        </button>
        <span {...stylex.props(styles.dateTimeNote)} suppressHydrationWarning>
          Time zone: {timeZoneLabel(zone)}
        </span>
      </span>
    </span>
  );
}

export function InputElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  fill = false,
  path = "element",
  placement = "input",
  size = "small",
}: InputElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  if (!isRenderableInput(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const medium = size === "medium";
  const sx = stylex.props(styles.input, medium && styles.inputMedium);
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
      if (element.multiline === true) {
        const multilineSx = stylex.props(styles.input, styles.inputMultiline);
        return (
          <textarea
            {...multilineSx}
            aria-labelledby={ariaLabelledBy}
            className={joinClassNames(multilineSx.className, className)}
            defaultValue={textInputInitialValue(element.initial_value)}
            maxLength={maxLength}
            minLength={minLength}
            onChange={onChange}
            placeholder={element.placeholder?.text}
            rows={3}
          />
        );
      }
      return (
        <input
          {...sx}
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(sx.className, className)}
          defaultValue={textInputInitialValue(element.initial_value)}
          maxLength={maxLength}
          minLength={minLength}
          onChange={onChange}
          placeholder={element.placeholder?.text ?? "Write something"}
          type="text"
        />
      );
    }
    case "email_text_input":
    case "url_text_input": {
      const iconSx = stylex.props(
        styles.input,
        medium && styles.inputMedium,
        styles.inputWithIcon,
        medium && styles.inputWithIconMedium,
      );
      const wrapSx = stylex.props(styles.inputIconWrap);
      const glyph = medium ? 18 : 16;
      return (
        <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
          <span
            {...stylex.props(styles.inputIcon, medium && styles.inputIconMedium)}
            aria-hidden="true"
          >
            {element.type === "email_text_input" ? (
              <MailIcon size={glyph} />
            ) : (
              <LinkIcon size={glyph} />
            )}
          </span>
          <input
            {...iconSx}
            aria-labelledby={ariaLabelledBy}
            defaultValue={textInputInitialValue(element.initial_value)}
            onChange={onChange}
            placeholder={
              element.placeholder?.text ??
              (element.type === "email_text_input" ? "Enter an email address" : "Enter a URL")
            }
            type={element.type === "email_text_input" ? "email" : "url"}
          />
        </span>
      );
    }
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
          placeholder={element.placeholder?.text ?? "Enter a number"}
          step={element.is_decimal_allowed === true ? "any" : 1}
          type="number"
        />
      );
    case "datepicker": {
      const pickerSx = stylex.props(
        styles.button,
        styles.picker,
        medium && styles.pickerMedium,
        (fill || placement === "input") && styles.pickerFull,
      );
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
          <span
            {...stylex.props(styles.pickerIcon, medium && styles.pickerIconLarge)}
            aria-hidden="true"
          >
            <CalendarIcon size={medium ? 15 : 13} />
          </span>
          <span
            {...stylex.props(
              styles.pickerLabel,
              styles.pickerLabelDate,
              element.initial_date === undefined && styles.pickerPlaceholder,
            )}
          >
            {element.initial_date === undefined
              ? (element.placeholder?.text ?? "Select a date")
              : datePickerLabel(element.initial_date)}
          </span>
          <span
            {...stylex.props(styles.pickerChevron, medium && styles.pickerChevronLarge)}
            aria-hidden="true"
          >
            <ChevronDownIcon size={16} />
          </span>
        </button>
      );
    }
    case "datetimepicker":
      return (
        <DateTimePicker
          aria-labelledby={ariaLabelledBy}
          className={className}
          initialDateTime={element.initial_date_time}
          onSelect={emit}
          stretch={fill || placement === "input"}
        />
      );
    case "timepicker": {
      const pickerSx = stylex.props(
        styles.button,
        styles.picker,
        styles.pickerTime,
        medium && styles.pickerMedium,
        medium && styles.pickerMediumTime,
        (fill || placement === "input") && styles.pickerFull,
      );
      return (
        <button
          {...pickerSx}
          aria-label="Select a time"
          aria-labelledby={ariaLabelledBy}
          className={joinClassNames(pickerSx.className, className)}
          onClick={() => {
            emit(element.initial_time ?? "");
          }}
          type="button"
        >
          <span
            {...stylex.props(styles.pickerIcon, medium && styles.pickerIconLarge)}
            aria-hidden="true"
          >
            <ClockIcon size={medium ? 15 : 13} />
          </span>
          <span
            {...stylex.props(
              styles.pickerLabel,
              // The 36px time value sits on the date field's line; the 28px
              // value rides the select's 19.5px line 1px higher.
              medium
                ? styles.pickerLabelDate
                : element.initial_time === undefined
                  ? undefined
                  : styles.pickerLabelTime,
              element.initial_time === undefined && styles.pickerPlaceholder,
            )}
          >
            {element.initial_time === undefined
              ? (element.placeholder?.text ?? "Select a time")
              : timePickerLabel(element.initial_time)}
          </span>
          <span
            {...stylex.props(
              styles.pickerChevron,
              styles.pickerChevronTime,
              medium && styles.pickerChevronLargeTime,
            )}
            aria-hidden="true"
          >
            <ChevronDownIcon size={16} />
          </span>
        </button>
      );
    }
    case "file_input": {
      // Slack renders an outline "Upload File" button over a hidden file input.
      const wrapSx = stylex.props(styles.fileInput);
      return (
        <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
          <label
            {...stylex.props(
              styles.button,
              medium && styles.buttonMedium,
              styles.buttonMore,
              styles.fileInputContent,
              styles.fileInputLabel,
            )}
          >
            <UploadIcon size={16} />
            Upload File
            <input
              {...stylex.props(styles.visuallyHidden)}
              aria-labelledby={ariaLabelledBy}
              accept={element.filetypes?.map((type) => `.${type}`).join(",")}
              multiple={(element.max_files ?? 10) > 1}
              onChange={(event) => {
                emit(event.currentTarget.files?.[0]?.name ?? "");
              }}
              type="file"
            />
          </label>
        </span>
      );
    }
    case "rich_text_input":
      return (
        <RichTextComposer
          aria-labelledby={ariaLabelledBy}
          className={className}
          element={element}
          onInput={emit}
          path={path}
        />
      );
  }
  return assertNever(element);
}

const COMPOSER_TOOLS: readonly (readonly [
  label: string,
  Icon: (props: IconProps) => ReactElement,
])[][] = [
  [
    ["Bold", BoldIcon],
    ["Italic", ItalicIcon],
    ["Underline", UnderlineIcon],
    ["Strikethrough", StrikethroughIcon],
  ],
  [
    ["Link", LinkIcon],
    ["Ordered list", ListOrderedIcon],
    ["Bulleted list", ListIcon],
  ],
  [
    ["Blockquote", TextQuoteIcon],
    ["Code", CodeIcon],
    ["Code block", CodeBlockIcon],
  ],
];

interface RichTextComposerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className: string | undefined;
  readonly element: Extract<InputElementData, { readonly type: "rich_text_input" }>;
  readonly onInput: (value: string) => void;
  readonly path: string;
}

/**
 * Slack's rich_text_input (measured 2026-09-05): a composer card with a
 * formatting toolbar, the editable area, and a footer holding the formatting
 * toggle (active, underlined) and the emoji picker. The toolbar and footer
 * buttons are display-only; the renderer does not implement Slack's editor.
 */
function RichTextComposer({
  "aria-labelledby": ariaLabelledBy,
  className,
  element,
  onInput,
  path,
}: RichTextComposerProps): ReactElement {
  const sx = stylex.props(styles.composer);
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      <div {...stylex.props(styles.composerToolbar)} aria-label="Formatting" role="toolbar">
        {COMPOSER_TOOLS.map((group, groupIndex) => (
          <Fragment key={group[0]?.[0] ?? String(groupIndex)}>
            {groupIndex === 0 ? null : (
              <span {...stylex.props(styles.composerSeparator)} aria-hidden="true" />
            )}
            {group.map(([label, Icon]) => (
              <button
                {...stylex.props(styles.composerButton, styles.composerToolbarButton)}
                aria-disabled="true"
                aria-label={label}
                key={label}
                type="button"
              >
                <Icon size={18} />
              </button>
            ))}
          </Fragment>
        ))}
      </div>
      <div
        {...stylex.props(styles.composerEditor)}
        aria-labelledby={ariaLabelledBy}
        contentEditable
        onInput={(event) => {
          onInput(event.currentTarget.textContent ?? "");
        }}
        role="textbox"
        suppressContentEditableWarning
      >
        {element.initial_value === undefined ? null : (
          <RichText block={element.initial_value} path={`${path}.initial_value`} />
        )}
      </div>
      <div {...stylex.props(styles.composerFooter)} aria-label="Composer actions" role="toolbar">
        <span {...stylex.props(styles.composerFooterButtons)}>
          <button
            {...stylex.props(
              styles.composerButton,
              styles.composerFooterButton,
              styles.composerFooterButtonActive,
            )}
            aria-label="Hide formatting"
            aria-pressed="true"
            type="button"
          >
            <FormattingIcon size={18} />
          </button>
          <button
            {...stylex.props(styles.composerButton, styles.composerFooterButton)}
            aria-label="Emoji"
            type="button"
          >
            <SmileIcon size={18} />
          </button>
        </span>
      </div>
    </div>
  );
}

export interface InteractiveElementProps extends ActionElementProps {
  readonly element: unknown;
  /** Stretch the control to its host cell (Slack's modal actions grid). */
  readonly fill?: boolean | undefined;
  readonly path?: string | undefined;
  readonly placement?: ElementPlacement | undefined;
}

export function InteractiveElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
  fill = false,
  path = "element",
  placement = "actions",
}: InteractiveElementProps): ReactElement {
  const { surface } = useBlockKitContext();
  if (!isKnownInteractiveElement(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const size = controlSize(surface, placement);
  switch (element.type) {
    case "image":
      return <ImageElement className={className} element={element} />;
    case "button":
      return (
        <ButtonElement
          blockId={blockId}
          className={className}
          element={element}
          fill={fill}
          placement={placement}
          size={size}
        />
      );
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
      return (
        <OverflowElement
          blockId={blockId}
          className={className}
          element={element}
          fill={fill}
          size={size}
        />
      );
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
          fill={fill}
          placement={placement}
          size={size}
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
          fill={fill}
          path={path}
          placement={placement}
          size={size}
        />
      );
    case "workflow_button": {
      if (!hasRenderableButtonText(element)) {
        return <UnhandledElement className={className} element={element} />;
      }
      const sx = stylex.props(styles.button, size === "medium" && styles.buttonMedium);
      return (
        <button {...sx} className={joinClassNames(sx.className, className)} type="button">
          {element.text.text}
        </button>
      );
    }
  }
  return assertNever(element);
}
