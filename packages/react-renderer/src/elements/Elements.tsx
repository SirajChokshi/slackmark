import * as stylex from "@stylexjs/stylex";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactEventHandler,
  type ReactNode,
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
import {
  addDays,
  addMonths,
  Calendar,
  isoDate,
  longDateLabel,
  parseIsoDate,
  type CalendarDate,
} from "./Calendar.js";
import { ConfirmDialog, confirmDialogData } from "./ConfirmDialog.js";
import { ActionMenu, OptionList, optionId, useDismissOnOutsidePress } from "./Menu.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  BlockKitSurface,
  ButtonElementData,
  ConfirmDialogData,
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

interface PendingConfirmation {
  readonly action: () => void;
  readonly confirm: ConfirmDialogData;
}

/**
 * Gates an element's `onAction` dispatch behind its `confirm` object, the
 * way the Builder does: the control's own state (a picked option, a checked
 * box) changes at once, the dialog asks, and confirming dispatches while
 * denying just closes.
 */
export function useConfirmation(): {
  readonly confirmed: (confirm: unknown, action: () => void) => void;
  readonly dialog: ReactNode;
} {
  const [pending, setPending] = useState<PendingConfirmation | undefined>(undefined);
  const confirmed = (confirm: unknown, action: () => void): void => {
    const data = confirmDialogData(confirm);
    if (data === undefined) {
      action();
    } else {
      setPending({ action, confirm: data });
    }
  };
  const dialog =
    pending === undefined ? null : (
      <ConfirmDialog
        confirm={pending.confirm}
        onConfirm={() => {
          setPending(undefined);
          pending.action();
        }}
        onDeny={() => {
          setPending(undefined);
        }}
      />
    );
  return { confirmed, dialog };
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
  const { confirmed, dialog } = useConfirmation();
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
    confirmed(element.confirm, () => {
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          ...(blockId === undefined ? {} : { blockId }),
          ...(element.value === undefined ? {} : { value: element.value }),
        });
      }
    });
  };
  const href = safeHref(element.url);
  if (href !== undefined) {
    return (
      <>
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
        {dialog}
      </>
    );
  }
  return (
    <>
      <button
        {...sx}
        aria-label={element.accessibility_label}
        className={joinClassNames(sx.className, className)}
        onClick={action}
        type="button"
      >
        {element.text.text}
      </button>
      {dialog}
    </>
  );
}

type OverflowElementData = Extract<InteractiveElementData, { readonly type: "overflow" }>;

export interface OverflowElementProps extends ActionElementProps {
  readonly element: OverflowElementData;
  readonly fill?: boolean | undefined;
  readonly size?: ControlSize | undefined;
}

/**
 * Overflow button plus Slack's action menu: the 30px outline button opens a
 * 250px menu 4px below it (measured 2026-09-06) whose 28px items fill
 * link-blue on hover and focus; picking an item dispatches its value and
 * closes the menu, Escape and outside presses close it, focus returns to
 * the button.
 */
export function OverflowElement({
  blockId,
  className,
  element,
  fill = false,
  size = "small",
}: OverflowElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const { confirmed, dialog } = useConfirmation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback((): void => {
    setOpen(false);
  }, []);
  useDismissOnOutsidePress(open, wrapRef, close);
  if (!isRecord(element) || !isOptionalString(element["action_id"])) {
    return <UnhandledElement className={className} element={element} />;
  }
  const items = isOptionList(element["options"])
    ? optionChoices(element["options"] as readonly OptionData[])
    : [];
  const sx = stylex.props(
    styles.button,
    size === "medium" && styles.buttonMedium,
    styles.overflowButton,
    size === "medium" && styles.overflowButtonMedium,
    fill && styles.controlFill,
  );
  const wrapSx = stylex.props(styles.overflowWrap, fill && styles.controlFill);
  return (
    <span {...wrapSx} className={joinClassNames(wrapSx.className, className)} ref={wrapRef}>
      <button
        {...sx}
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More options"
        onClick={() => {
          setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        ref={buttonRef}
        type="button"
      >
        {/* Overflow dots measured 3px wide on a 12px span (Builder capture) —
            the 16px ellipsis glyph reproduces both; medium buttons carry Slack's
            15px glyph, drawn at 18px. */}
        <EllipsisIcon size={size === "medium" ? 18 : 16} />
      </button>
      {open ? (
        <ActionMenu
          id={menuId}
          items={items}
          label="More options"
          onClose={() => {
            close();
            buttonRef.current?.focus();
          }}
          onPick={(item) => {
            close();
            buttonRef.current?.focus();
            confirmed(element["confirm"], () => {
              if (element.action_id !== undefined) {
                onAction?.({
                  actionId: element.action_id,
                  type: element.type,
                  value: item.value,
                  ...(blockId === undefined ? {} : { blockId }),
                });
              }
            });
          }}
        />
      ) : null}
      {dialog}
    </span>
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
  const { confirmed, dialog } = useConfirmation();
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
                  const actionId = element.action_id;
                  confirmed(element.confirm, () => {
                    onAction?.({
                      actionId,
                      type: element.type,
                      ...(blockId === undefined ? {} : { blockId }),
                      ...(values === undefined ? { value } : { values }),
                    });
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
      {dialog}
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
  /** Secondary text after the label (option `description`). */
  readonly description?: string | undefined;
  /** Option-group label the option belongs to. */
  readonly group?: string | undefined;
  readonly label: string;
  /** Drawn in the muted tone (Slack's "Clear selection" row). */
  readonly muted?: boolean | undefined;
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

function optionChoice(option: OptionData, index: number): SelectChoice {
  return {
    description: option.description?.text,
    label: option.text.text,
    value: optionValue(option, index),
  };
}

function optionChoices(options: readonly OptionData[]): readonly SelectChoice[] {
  return options.map(optionChoice);
}

/** Options of a static select, remembering each option group's label. */
function selectionChoices(
  element: Extract<
    InteractiveElementData,
    { readonly type: "multi_static_select" | "static_select" }
  >,
): readonly SelectChoice[] {
  if (element.options !== undefined) {
    return optionChoices(element.options);
  }
  let offset = 0;
  return (element.option_groups ?? []).flatMap((group) => {
    const choices = group.options.map((option, index) => ({
      ...optionChoice(option, offset + index),
      group: group.label.text,
    }));
    offset += group.options.length;
    return choices;
  });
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
        choices: selectionChoices(element),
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
        choices: selectionChoices(element),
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
/** Value of Slack's "Clear selection" list row; picking it empties the control. */
const CLEAR_SELECTION_VALUE = "";

function selectedLabels(
  choices: readonly SelectChoice[],
  selected: readonly string[],
): readonly SelectChoice[] {
  return choices.filter((choice) => selected.includes(choice.value));
}

interface MultiSelectFieldProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly choices: readonly SelectChoice[];
  readonly className?: string | undefined;
  readonly label: string;
  readonly onChange: (values: readonly string[]) => void;
  readonly selected: readonly string[];
  readonly type?: string | undefined;
}

/**
 * Slack's multi-select token field (input blocks and the picker dialog): a
 * 36px field holding 29px option tokens followed by the search input; the
 * list opens on focus or click, Enter toggles the active row, Backspace on an
 * empty query removes the last token.
 */
function MultiSelectField({
  "aria-labelledby": ariaLabelledBy,
  choices,
  className,
  label,
  onChange,
  selected,
  type,
}: MultiSelectFieldProps): ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const close = useCallback((): void => {
    setOpen(false);
    setQuery("");
  }, []);
  useDismissOnOutsidePress(open, wrapRef, close);
  const needle = query.trim().toLowerCase();
  const visibleChoices =
    needle === ""
      ? choices
      : choices.filter((choice) => choice.label.toLowerCase().includes(needle));
  const selectedChoices = selectedLabels(choices, selected);
  const openList = (): void => {
    setActiveIndex(0);
    setOpen(true);
  };
  const toggle = (choice: SelectChoice): void => {
    onChange(
      selected.includes(choice.value)
        ? selected.filter((value) => value !== choice.value)
        : [...selected, choice.value],
    );
    setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.min(index + 1, Math.max(visibleChoices.length - 1, 0)));
        } else {
          openList();
        }
        break;
      case "ArrowUp":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.max(index - 1, 0));
        }
        break;
      case "Home":
        if (open) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (open) {
          event.preventDefault();
          setActiveIndex(Math.max(visibleChoices.length - 1, 0));
        }
        break;
      case "Enter": {
        event.preventDefault();
        if (!open) {
          openList();
          break;
        }
        const choice = visibleChoices[activeIndex];
        if (choice !== undefined) {
          toggle(choice);
        }
        break;
      }
      case " ":
        if (!open && query === "") {
          event.preventDefault();
          openList();
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          // Only the list closes; a surrounding dialog stays open.
          event.stopPropagation();
          close();
        }
        break;
      case "Tab":
        close();
        break;
      case "Backspace":
        // Slack removes the last token when the search box is empty.
        if (query === "" && selected.length > 0) {
          onChange(selected.slice(0, -1));
        }
        break;
      default:
        break;
    }
  };
  const activeChoice = open ? visibleChoices[activeIndex] : undefined;
  const wrapSx = stylex.props(styles.selectWrap, styles.selectWrapFull);
  return (
    <span
      {...wrapSx}
      className={joinClassNames(wrapSx.className, className)}
      data-select={type}
      data-select-open={open ? "" : undefined}
      ref={wrapRef}
    >
      <span
        {...stylex.props(
          styles.multiField,
          selectedChoices.length > 0 && styles.multiFieldWithTokens,
        )}
        data-select-face
        onMouseDown={(event) => {
          if (event.target !== inputRef.current) {
            event.preventDefault();
            inputRef.current?.focus();
          }
          if (open) {
            close();
          } else {
            openList();
          }
        }}
      >
        <span {...stylex.props(styles.multiTokenRow)}>
          {selectedChoices.map((choice) => (
            <Fragment key={choice.value}>
              <span {...stylex.props(styles.multiToken)} aria-hidden="true">
                <span {...stylex.props(styles.multiTokenLabel)}>{choice.label}</span>
                <span {...stylex.props(styles.multiTokenRemove)}>
                  <XIcon size={18} />
                </span>
              </span>
              {"\u00A0"}
            </Fragment>
          ))}
          <input
            {...stylex.props(styles.multiSearchInput)}
            aria-activedescendant={
              activeChoice === undefined ? undefined : optionId(listId, activeIndex)
            }
            aria-autocomplete="list"
            aria-controls={open ? listId : undefined}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-label={label}
            aria-labelledby={ariaLabelledBy}
            autoComplete="off"
            onBlur={(event) => {
              if (
                !(
                  event.relatedTarget instanceof Node &&
                  wrapRef.current?.contains(event.relatedTarget)
                )
              ) {
                close();
              }
            }}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setActiveIndex(0);
              if (!open) {
                setOpen(true);
              }
            }}
            onKeyDown={onKeyDown}
            placeholder={selectedChoices.length === 0 ? label : undefined}
            ref={inputRef}
            role="combobox"
            type="text"
            value={query}
          />
        </span>
      </span>
      {open ? (
        <OptionList
          activeIndex={activeIndex}
          choices={visibleChoices}
          id={listId}
          label={label}
          multiple
          onPick={toggle}
          selected={selected}
          variant="select"
        />
      ) : null}
    </span>
  );
}

interface MultiSelectDialogProps {
  readonly choices: readonly SelectChoice[];
  readonly label: string;
  readonly onCancel: () => void;
  readonly onConfirm: (values: readonly string[]) => void;
  readonly selected: readonly string[];
}

/**
 * The picker dialog Slack opens for multi-select summary buttons (measured
 * 2026-09-06): a 520px card centred over a 60% black scrim — 68px header
 * (22px/900 title, 36px close button), the token field 14px into the body,
 * and a 76px footer with Cancel and Confirm. Picks are drafted until Confirm.
 */
function MultiSelectDialog({
  choices,
  label,
  onCancel,
  onConfirm,
  selected,
}: MultiSelectDialogProps): ReactElement {
  const [draft, setDraft] = useState<readonly string[]>(selected);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Slack leaves the field unfocused (no ring); the dialog takes focus so
  // Escape closes it.
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);
  return (
    <div
      {...stylex.props(styles.dialogScrim)}
      data-dialog-scrim
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        {...stylex.props(styles.dialog)}
        aria-labelledby={titleId}
        aria-modal="true"
        data-dialog
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          }
        }}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div {...stylex.props(styles.dialogHeader)}>
          <h1 {...stylex.props(styles.dialogTitle)} id={titleId}>
            {label}
          </h1>
          <button
            {...stylex.props(styles.dialogClose)}
            aria-label="Close"
            onClick={onCancel}
            type="button"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div {...stylex.props(styles.dialogBody)}>
          <MultiSelectField choices={choices} label={label} onChange={setDraft} selected={draft} />
        </div>
        <div {...stylex.props(styles.dialogFooter)}>
          <button
            {...stylex.props(styles.button, styles.buttonMedium, styles.dialogButton)}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            {...stylex.props(
              styles.button,
              styles.buttonMedium,
              styles.buttonPrimary,
              styles.dialogButton,
              styles.dialogConfirm,
            )}
            onClick={() => {
              onConfirm(draft);
            }}
            type="button"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Slack renders selects as a searchable "search-select": a styled face (value
 * text, chevron, tokens) over a text input that owns focus, and a listbox
 * popover that opens on focus, filters as you type, and closes on pick or
 * dismissal. The renderer reproduces that structure (measured 2026-09-05/06,
 * light and dark):
 *
 * - single select: 190x28 pill in actions/accessories, full width in input
 *   blocks; 13px value on a 19.5px line, 20px caret slot at the inline end.
 *   Open, the input shows the placeholder under the focus ring and the list
 *   hangs 4px into the pill, 12px past its start, at least 322px wide.
 * - multi select in an input block: 36px field with a 15px placeholder, or
 *   29px option tokens with a remove glyph followed by the search caret; the
 *   list tints the active row and shows the Enter keycap.
 * - multi select as a section accessory: outline button reading the
 *   placeholder or "N selected".
 *
 * The input carries the combobox semantics (`aria-expanded`,
 * `aria-activedescendant`); arrows move the active row, Enter picks (and
 * toggles in multi lists), Escape and outside presses close.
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
  const { confirmed, dialog } = useConfirmation();
  const [pickedValues, setPickedValues] = useState<readonly string[] | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const close = useCallback((): void => {
    setOpen(false);
    setQuery("");
  }, []);
  useDismissOnOutsidePress(open, wrapRef, close);
  if (!isRenderableSelect(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const { choices, initialValues, label, multiple } = selectRenderModel(element);
  const selectedValues = pickedValues ?? initialValues;
  // Workspace-backed selects have no options until Slack resolves them; the
  // preview offers one stand-in so the control stays operable.
  const effectiveChoices = choices.length === 0 ? [PREVIEW_CHOICE] : choices;
  const selectedChoices = selectedLabels(effectiveChoices, selectedValues);
  // Input-block selects lead the list with Slack's muted "Clear selection"
  // row while they hold a value (measured 2026-09-06).
  const listChoices: readonly SelectChoice[] =
    !multiple && placement === "input" && selectedChoices.length > 0
      ? [
          { label: "Clear selection", muted: true, value: CLEAR_SELECTION_VALUE },
          ...effectiveChoices,
        ]
      : effectiveChoices;
  const needle = query.trim().toLowerCase();
  const visibleChoices =
    needle === ""
      ? listChoices
      : listChoices.filter((choice) => choice.label.toLowerCase().includes(needle));

  const commit = (values: readonly string[], value: string): void => {
    setPickedValues(values);
    confirmed(element.confirm, () => {
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          ...(blockId === undefined ? {} : { blockId }),
          ...(multiple ? { values } : { value }),
        });
      }
    });
  };
  // The cursor opens on the first real option, past a "Clear selection" row.
  const firstOptionIndex = listChoices.findIndex((choice) => choice.muted !== true);
  const openList = (): void => {
    setActiveIndex(Math.max(firstOptionIndex, 0));
    setOpen(true);
  };
  const pick = (choice: SelectChoice): void => {
    if (multiple) {
      const next = selectedValues.includes(choice.value)
        ? selectedValues.filter((value) => value !== choice.value)
        : [...selectedValues, choice.value];
      commit(next, choice.value);
      setQuery("");
      return;
    }
    if (choice.value === CLEAR_SELECTION_VALUE) {
      commit([], "");
    } else {
      commit([choice.value], choice.value);
    }
    close();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.min(index + 1, Math.max(visibleChoices.length - 1, 0)));
        } else {
          openList();
        }
        break;
      case "ArrowUp":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.max(index - 1, 0));
        }
        break;
      case "Home":
        if (open) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (open) {
          event.preventDefault();
          setActiveIndex(Math.max(visibleChoices.length - 1, 0));
        }
        break;
      case "Enter": {
        event.preventDefault();
        if (!open) {
          openList();
          break;
        }
        const choice = visibleChoices[activeIndex];
        if (choice !== undefined) {
          pick(choice);
        }
        break;
      }
      case " ":
        if (!open && query === "") {
          event.preventDefault();
          openList();
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          close();
        }
        break;
      case "Tab":
        close();
        break;
      case "Backspace":
        // Slack removes the last token when the search box is empty.
        if (multiple && query === "" && selectedValues.length > 0) {
          const last = selectedValues[selectedValues.length - 1];
          commit(selectedValues.slice(0, -1), last ?? "");
        }
        break;
      default:
        break;
    }
  };
  const onInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setQuery(event.currentTarget.value);
    setActiveIndex(0);
    if (!open) {
      setOpen(true);
    }
  };
  const onFacePointerDown = (event: MouseEvent<HTMLElement>): void => {
    if (event.target !== inputRef.current) {
      event.preventDefault();
      inputRef.current?.focus();
    }
    if (open) {
      close();
    } else {
      openList();
    }
  };
  const onBlur = (event: FocusEvent<HTMLInputElement>): void => {
    if (!(event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget))) {
      close();
    }
  };
  const activeChoice = open ? visibleChoices[activeIndex] : undefined;
  const comboboxProps = {
    "aria-activedescendant": activeChoice === undefined ? undefined : optionId(listId, activeIndex),
    "aria-autocomplete": "list" as const,
    "aria-controls": open ? listId : undefined,
    "aria-expanded": open,
    "aria-haspopup": "listbox" as const,
    "aria-label": label,
    "aria-labelledby": ariaLabelledBy,
    autoComplete: "off",
    onBlur,
    onChange: onInputChange,
    onKeyDown,
    ref: inputRef,
    role: "combobox" as const,
    type: "text",
    value: query,
  };
  const list = open ? (
    <OptionList
      activeIndex={activeIndex}
      choices={visibleChoices}
      id={listId}
      label={label}
      multiple={multiple}
      onPick={pick}
      selected={selectedValues}
      variant="select"
    />
  ) : null;

  if (multiple) {
    if (placement === "input") {
      return (
        <>
          <MultiSelectField
            aria-labelledby={ariaLabelledBy}
            choices={effectiveChoices}
            className={className}
            label={label}
            onChange={(values) => {
              commit(values, values[values.length - 1] ?? "");
            }}
            selected={selectedValues}
            type={element.type}
          />
          {dialog}
        </>
      );
    }
    // Section accessories and actions show a summary button; Slack opens a
    // picker dialog for it (measured 2026-09-06).
    const wrapSx = stylex.props(styles.selectWrap, styles.selectWrapAuto);
    return (
      <span
        {...wrapSx}
        className={joinClassNames(wrapSx.className, className)}
        data-select={element.type}
        data-select-open={open ? "" : undefined}
        ref={wrapRef}
      >
        <button
          {...stylex.props(styles.button, styles.multiSummaryButton)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={label}
          aria-labelledby={ariaLabelledBy}
          data-select-face
          onClick={() => {
            setOpen(true);
          }}
          ref={summaryRef}
          type="button"
        >
          <span data-select-value>
            {selectedChoices.length === 0 ? label : `${String(selectedChoices.length)} selected`}
          </span>
        </button>
        {open ? (
          <MultiSelectDialog
            choices={effectiveChoices}
            label={label}
            onCancel={() => {
              close();
              summaryRef.current?.focus();
            }}
            onConfirm={(values) => {
              commit(values, values[values.length - 1] ?? "");
              close();
              summaryRef.current?.focus();
            }}
            selected={selectedValues}
          />
        ) : null}
        {dialog}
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
      data-select-open={open ? "" : undefined}
      ref={wrapRef}
    >
      <span
        {...stylex.props(styles.selectFace, medium && styles.selectFaceMedium)}
        data-select-face
        onMouseDown={onFacePointerDown}
      >
        <input
          {...comboboxProps}
          {...stylex.props(
            styles.selectInput,
            medium && styles.selectInputMedium,
            open && styles.selectInputOpen,
          )}
          placeholder={label}
        />
        {/* Open, the input's own placeholder takes the value's place; the
            value span stays as the spacer that keeps the caret at the end. */}
        <span
          {...stylex.props(
            styles.selectValue,
            medium && styles.selectValueMedium,
            selectedChoice === undefined && styles.selectPlaceholder,
            selectedChoice === undefined && medium && styles.selectPlaceholderMedium,
            open && styles.selectValueOpen,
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
      {list}
      {dialog}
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

/** Today in the viewer's zone (client only; the calendar never renders on the server). */
function todayDate(): CalendarDate {
  const now = new Date();
  return { day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear() };
}

/** Parse Slack's field format, MM/DD/YYYY (also M/D/YYYY and YYYY-MM-DD). */
function parseDateInput(text: string): CalendarDate | undefined {
  const slash = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(text);
  if (slash !== null) {
    return parseIsoDate(
      `${slash[3] ?? ""}-${(slash[1] ?? "").padStart(2, "0")}-${(slash[2] ?? "").padStart(2, "0")}`,
    );
  }
  return parseIsoDate(text.trim());
}

interface DatePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className?: string | undefined;
  /** Shown in the field instead of MM/DD/YYYY (the datetimepicker's long date). */
  readonly label?: string | undefined;
  /** Adds the calendar's "Clear selection" footer. */
  readonly onClear?: (() => void) | undefined;
  readonly onPick: (date: CalendarDate) => void;
  readonly placeholder: string;
  readonly stretch: boolean;
  readonly value: CalendarDate | undefined;
  readonly variant: PickerVariant;
}

/**
 * Slack's date field: a text input (MM/DD/YYYY) with the calendar glyph and a
 * caret trigger; clicking either, or focusing the field, drops the calendar
 * 4px into the field's bottom edge, flush with its end (medium and large
 * fields inset it 4px), flipping above the field when the viewport has no
 * room below (measured 2026-09-06). Arrows move the calendar cursor, Enter
 * picks it (or a typed date), Escape closes.
 */
function DatePicker({
  "aria-labelledby": ariaLabelledBy,
  className,
  label,
  onClear,
  onPick,
  placeholder,
  stretch,
  value,
  variant,
}: DatePickerProps): ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState<CalendarDate>(() => value ?? { day: 1, month: 1, year: 1970 });
  const [active, setActive] = useState<CalendarDate | undefined>(undefined);
  const [today, setToday] = useState<CalendarDate>(() => value ?? { day: 1, month: 1, year: 1970 });
  const [above, setAbove] = useState(false);
  // Slack moves focus into the calendar when the caret trigger opens it; the
  // field keeps focus (and its ring) when the field itself is clicked.
  const [fromTrigger, setFromTrigger] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const calendarId = useId();
  const close = useCallback((): void => {
    setOpen(false);
    setQuery("");
  }, []);
  useDismissOnOutsidePress(open, wrapRef, close);
  useLayoutEffect(() => {
    if (!open) {
      setAbove(false);
      return;
    }
    // Slack flips the calendar above the field when it would run off the
    // bottom of the viewport; decide before paint so it never flashes below.
    const popover = wrapRef.current?.querySelector<HTMLElement>("[data-popover='calendar']");
    const field = wrapRef.current?.getBoundingClientRect();
    if (popover !== null && popover !== undefined && field !== undefined) {
      const size = popover.getBoundingClientRect();
      setAbove(
        field.bottom - 4 + size.height > window.innerHeight && field.top + 4 - size.height >= 0,
      );
    }
  }, [open, month]);
  const fieldText =
    label ??
    (value === undefined
      ? undefined
      : `${String(value.month).padStart(2, "0")}/${String(value.day).padStart(2, "0")}/${String(value.year)}`);
  const openCalendar = (viaTrigger: boolean): void => {
    const now = todayDate();
    setToday(now);
    setMonth(value ?? now);
    setActive(value ?? now);
    setQuery(fieldText ?? "");
    setFromTrigger(viaTrigger);
    setOpen(true);
  };
  const pick = (date: CalendarDate): void => {
    onPick(date);
    close();
  };
  const moveActive = (next: CalendarDate): void => {
    setActive(next);
    if (next.month !== month.month || next.year !== month.year) {
      setMonth(next);
    }
  };
  // Shared by the field and the calendar dialog (which holds focus after the
  // caret trigger opened it), so arrows, PageUp/PageDown and Enter work from
  // either.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCalendar(false);
      }
      return;
    }
    const cursor = active ?? value ?? today;
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        moveActive(addDays(cursor, -1));
        break;
      case "ArrowRight":
        event.preventDefault();
        moveActive(addDays(cursor, 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(addDays(cursor, -7));
        break;
      case "ArrowDown":
        event.preventDefault();
        moveActive(addDays(cursor, 7));
        break;
      case "PageUp":
        event.preventDefault();
        moveActive(addMonths(cursor, event.shiftKey ? -12 : -1));
        break;
      case "PageDown":
        event.preventDefault();
        moveActive(addMonths(cursor, event.shiftKey ? 12 : 1));
        break;
      case "Enter": {
        event.preventDefault();
        const typed = parseDateInput(query);
        if (typed !== undefined && query.trim() !== (fieldText ?? "")) {
          pick(typed);
        } else {
          pick(cursor);
        }
        break;
      }
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "Tab":
        close();
        break;
      default:
        break;
    }
  };
  const medium = variant !== "small";
  const wrapSx = stylex.props(styles.pickerWrap, stretch && styles.pickerWrapFull);
  return (
    <span
      {...wrapSx}
      className={joinClassNames(wrapSx.className, className)}
      data-picker="date"
      data-picker-open={open ? "" : undefined}
      ref={wrapRef}
    >
      <span
        {...stylex.props(
          styles.button,
          styles.picker,
          variant === "medium" && styles.pickerMedium,
          variant === "large" && styles.pickerLarge,
          variant === "large" && styles.dateTimeDateField,
          stretch && styles.pickerFull,
          stretch && variant === "large" && styles.controlFill,
          styles.pickerFace,
          open && styles.pickerFaceOpen,
        )}
        onMouseDown={(event) => {
          if (event.target !== inputRef.current) {
            event.preventDefault();
            inputRef.current?.focus();
          }
          if (open) {
            close();
          } else {
            openCalendar(false);
          }
        }}
      >
        <input
          {...stylex.props(
            styles.selectInput,
            styles.timeInput,
            styles.dateInput,
            medium && styles.timeInputMedium,
            medium && styles.dateInputMedium,
            open && !fromTrigger && styles.selectInputOpen,
          )}
          aria-controls={open ? calendarId : undefined}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Select a date"
          aria-labelledby={ariaLabelledBy}
          autoComplete="off"
          onBlur={(event) => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                wrapRef.current?.contains(event.relatedTarget)
              )
            ) {
              close();
            }
          }}
          onChange={(event) => {
            if (!open) {
              // Initialise month, today and cursor like any other open.
              openCalendar(false);
            }
            setQuery(event.currentTarget.value);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          ref={inputRef}
          role="combobox"
          type="text"
          value={open && !fromTrigger ? query : ""}
        />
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
            fieldText === undefined && styles.pickerPlaceholder,
            open && !fromTrigger && styles.selectValueOpen,
          )}
          aria-hidden="true"
          data-picker-value
        >
          {fieldText ?? placeholder}
        </span>
        <button
          {...stylex.props(
            styles.pickerChevron,
            medium && styles.pickerChevronLarge,
            styles.pickerTrigger,
            medium && styles.pickerTriggerLarge,
          )}
          aria-controls={open ? calendarId : undefined}
          aria-expanded={open}
          aria-label="Open calendar"
          onClick={() => {
            if (open) {
              close();
            } else {
              openCalendar(true);
            }
          }}
          onMouseDown={(event) => {
            // Keep the field unfocused: Slack's trigger opens the calendar
            // without the field's ring.
            event.preventDefault();
            event.stopPropagation();
          }}
          tabIndex={-1}
          type="button"
        >
          <ChevronDownIcon size={16} />
        </button>
      </span>
      {open ? (
        <Calendar
          above={above}
          active={active}
          id={calendarId}
          inset={medium}
          month={month}
          onClear={onClear}
          onClose={close}
          onKeyDown={onKeyDown}
          onMonthChange={(delta) => {
            setMonth((current) => addMonths(current, delta));
          }}
          onPick={pick}
          selected={value}
          takeFocus={fromTrigger}
          today={today}
        />
      ) : null}
    </span>
  );
}

interface DateTimePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className: string | undefined;
  readonly initialDateTime: number | undefined;
  readonly onSelect: (value: string) => void;
  /** Input blocks stretch the row to the block; the date pill then fills its column. */
  readonly stretch: boolean;
}

/** Slack's time list: every hour of the day, on the hour. */
const HOURLY_TIMES: readonly SelectChoice[] = Array.from({ length: 24 }, (_, hour) => {
  const value = `${String(hour).padStart(2, "0")}:00`;
  return { label: timePickerLabel(value), value };
});

/** Parse "2:30 PM", "14:30" or "2pm" into Slack's HH:MM. */
function parseTimeInput(text: string): string | undefined {
  const match = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m?\.?)?\s*$/i.exec(text);
  if (match === null) {
    return undefined;
  }
  let hours = Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minutes > 59) {
    return undefined;
  }
  if (meridiem !== undefined) {
    if (hours < 1 || hours > 12) {
      return undefined;
    }
    hours = (hours % 12) + (meridiem.startsWith("p") ? 12 : 0);
  } else if (hours > 23) {
    return undefined;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

type PickerVariant = "large" | "medium" | "small";

interface TimePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className?: string | undefined;
  readonly full: boolean;
  /** Shown in the pill instead of the value's own h:mm label. */
  readonly label?: string | undefined;
  /** Leads the list with Slack's muted "Clear selection" row (datetimepicker). */
  readonly onClear?: (() => void) | undefined;
  readonly onPick: (value: string) => void;
  readonly placeholder: string;
  /** HH:MM */
  readonly value: string | undefined;
  readonly variant: PickerVariant;
}

/**
 * Slack's timepicker is a search-select over the 24 hours of the day
 * (measured 2026-09-06): opening focuses a text input that shows the current
 * value fully selected (or the placeholder), and drops a list 4px into the
 * pill, 12px past its start and 22px wider than it. Typing filters the hours;
 * Enter also accepts a typed time such as "2:30 PM".
 */
function TimePicker({
  "aria-labelledby": ariaLabelledBy,
  className,
  full,
  label: labelOverride,
  onClear,
  onPick,
  placeholder,
  value,
  variant,
}: TimePickerProps): ReactElement {
  const medium = variant !== "small";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const close = useCallback((): void => {
    setOpen(false);
    setQuery("");
  }, []);
  // Set by openList (click or keyboard): the current value is then shown
  // fully selected so typing replaces it. A keystroke that opens the list
  // must keep its caret, so it does not set this.
  const selectOnOpen = useRef(false);
  useDismissOnOutsidePress(open, wrapRef, close);
  useEffect(() => {
    if (!open || !selectOnOpen.current) {
      return undefined;
    }
    selectOnOpen.current = false;
    // Wait a frame so the opening click's own caret placement is over.
    const frame = requestAnimationFrame(() => {
      inputRef.current?.select();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [open]);
  const label = labelOverride ?? (value === undefined ? undefined : timePickerLabel(value));
  const needle = query.trim().toLowerCase();
  const allChoices: readonly SelectChoice[] =
    onClear === undefined || value === undefined
      ? HOURLY_TIMES
      : [{ label: "Clear selection", muted: true, value: CLEAR_SELECTION_VALUE }, ...HOURLY_TIMES];
  const visibleChoices =
    needle === "" || needle === label?.toLowerCase()
      ? allChoices
      : allChoices.filter((choice) => choice.label.toLowerCase().includes(needle));
  const openList = (): void => {
    // Unlike select lists, the time list opens with no active row.
    setActiveIndex(-1);
    setQuery(label ?? "");
    selectOnOpen.current = true;
    setOpen(true);
  };
  const pick = (next: string): void => {
    if (next === CLEAR_SELECTION_VALUE) {
      onClear?.();
    } else {
      onPick(next);
    }
    close();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.min(index + 1, Math.max(visibleChoices.length - 1, 0)));
        } else {
          openList();
        }
        break;
      case "ArrowUp":
        event.preventDefault();
        if (open) {
          setActiveIndex((index) => Math.max(index - 1, 0));
        }
        break;
      case "Enter": {
        event.preventDefault();
        if (!open) {
          openList();
          break;
        }
        // A row the arrows reached wins; otherwise a typed time is accepted.
        const choice = activeIndex >= 0 ? visibleChoices[activeIndex] : undefined;
        const typed = parseTimeInput(query);
        if (choice !== undefined) {
          pick(choice.value);
        } else if (needle !== "" && typed !== undefined) {
          pick(typed);
        }
        break;
      }
      case " ":
        if (!open) {
          event.preventDefault();
          openList();
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          close();
        }
        break;
      case "Tab":
        close();
        break;
      default:
        break;
    }
  };
  const activeChoice = open && activeIndex >= 0 ? visibleChoices[activeIndex] : undefined;
  const faceSx = stylex.props(
    styles.button,
    styles.picker,
    styles.pickerTime,
    variant === "medium" && styles.pickerMedium,
    variant === "medium" && styles.pickerMediumTime,
    variant === "large" && styles.pickerLarge,
    variant === "large" && styles.pickerLargeTime,
    full && styles.pickerFull,
    styles.pickerFace,
    open && styles.pickerFaceOpen,
  );
  const wrapSx = stylex.props(styles.pickerWrap, full && styles.pickerWrapFull);
  return (
    <span
      {...wrapSx}
      className={joinClassNames(wrapSx.className, className)}
      data-picker="time"
      data-picker-open={open ? "" : undefined}
      ref={wrapRef}
    >
      <span
        {...faceSx}
        onMouseDown={(event) => {
          if (event.target !== inputRef.current) {
            event.preventDefault();
            inputRef.current?.focus();
          }
          if (open) {
            close();
          } else {
            openList();
          }
        }}
      >
        <input
          {...stylex.props(
            styles.selectInput,
            styles.timeInput,
            medium && styles.timeInputMedium,
            variant === "large" && styles.timeInputLarge,
            open && styles.selectInputOpen,
          )}
          aria-activedescendant={
            activeChoice === undefined ? undefined : optionId(listId, activeIndex)
          }
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label="Select a time"
          aria-labelledby={ariaLabelledBy}
          autoComplete="off"
          onBlur={(event) => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                wrapRef.current?.contains(event.relatedTarget)
              )
            ) {
              close();
            }
          }}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            // Typing narrows the list without choosing a row.
            setActiveIndex(-1);
            if (!open) {
              setOpen(true);
            }
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          ref={inputRef}
          role="combobox"
          type="text"
          value={open ? query : ""}
        />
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
              : label === undefined
                ? undefined
                : styles.pickerLabelTime,
            label === undefined && styles.pickerPlaceholder,
            open && styles.selectValueOpen,
          )}
          aria-hidden="true"
          data-picker-value
        >
          {label ?? placeholder}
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
      </span>
      {open ? (
        <OptionList
          activeIndex={activeIndex}
          choices={visibleChoices}
          id={listId}
          label="Select a time"
          multiple={false}
          onPick={(choice) => {
            pick(choice.value);
          }}
          selected={value === undefined ? [] : [value]}
          variant="time"
        />
      ) : null}
    </span>
  );
}

interface ZonedParts extends CalendarDate {
  readonly hour: number;
  readonly minute: number;
}

/** Wall-clock parts of an instant in `zone`. */
function zonedParts(timestamp: number, zone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    timeZone: zone,
    year: "numeric",
  }).formatToParts(new Date(timestamp * 1000));
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((candidate) => candidate.type === type)?.value ?? "0");
  return {
    day: read("day"),
    hour: read("hour") % 24,
    minute: read("minute"),
    month: read("month"),
    year: read("year"),
  };
}

/** Seconds since the epoch for wall-clock parts read as UTC (years 0–99 included). */
function wallSeconds(parts: ZonedParts): number {
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  date.setUTCHours(parts.hour, parts.minute, 0, 0);
  return date.getTime() / 1000;
}

/**
 * The instant (seconds) at which `zone` shows the given wall-clock parts. A
 * wall time inside a spring-forward gap does not exist; like Slack's picker,
 * the later (post-gap) instant is used.
 */
function zonedInstant(wall: ZonedParts, zone: string): number {
  const target = wallSeconds(wall);
  let timestamp = target;
  let drift = 0;
  for (let pass = 0; pass < 3; pass += 1) {
    drift = wallSeconds(zonedParts(timestamp, zone)) - target;
    if (drift === 0) {
      return timestamp;
    }
    timestamp -= drift;
  }
  // Still drifting: the wall time falls in a gap. Take the later instant.
  return Math.max(timestamp, timestamp + drift);
}

/**
 * Builder golden (choices-pickers): two 229x36 pills (date, time) and a
 * "Time zone: ..." note that hangs under the time pill and wraps at its
 * width. initial_date_time is an absolute instant, so labels show the
 * viewer's zone; the server renders UTC and the client re-labels after
 * hydration. The date pill opens the calendar (with Slack's "Clear
 * selection" footer) and the time pill the hourly list; picking either
 * keeps the other half of the instant.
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
  // null records an explicit "Clear selection".
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const instant = picked === undefined ? initialDateTime : (picked ?? undefined);
  const parts = instant === undefined ? undefined : zonedParts(instant, zone);
  const labels =
    instant === undefined
      ? { date: "Select a date", time: "Select a time" }
      : dateTimePickerLabels(instant, zone);
  const commit = (next: number): void => {
    setPicked(next);
    onSelect(String(next));
  };
  const pickDate = (date: CalendarDate): void => {
    const time = parts ?? { hour: 12, minute: 0 };
    commit(zonedInstant({ ...date, hour: time.hour, minute: time.minute }, zone));
  };
  const pickTime = (value: string): void => {
    const hour = Number(value.slice(0, 2));
    const minute = Number(value.slice(3, 5));
    const day = parts ?? zonedParts(Math.floor(Date.now() / 1000), zone);
    commit(zonedInstant({ day: day.day, hour, minute, month: day.month, year: day.year }, zone));
  };
  const clear = (): void => {
    setPicked(null);
    onSelect("");
  };
  const rowSx = stylex.props(styles.dateTimeRow, stretch && styles.dateTimeRowFull);
  return (
    <span
      {...rowSx}
      aria-labelledby={ariaLabelledBy}
      className={joinClassNames(rowSx.className, className)}
      role="group"
    >
      <span {...stylex.props(styles.dateTimeColumn)} suppressHydrationWarning>
        <DatePicker
          label={instant === undefined ? undefined : labels.date}
          onClear={instant === undefined ? undefined : clear}
          onPick={pickDate}
          placeholder="Select a date"
          stretch={stretch}
          value={
            parts === undefined
              ? undefined
              : { day: parts.day, month: parts.month, year: parts.year }
          }
          variant="large"
        />
      </span>
      <span {...stylex.props(styles.dateTimeColumn)}>
        <TimePicker
          full={false}
          label={instant === undefined ? undefined : labels.time}
          onClear={clear}
          onPick={pickTime}
          placeholder="Select a time"
          value={
            parts === undefined
              ? undefined
              : `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
          }
          variant="large"
        />
        <span {...stylex.props(styles.dateTimeNote)} suppressHydrationWarning>
          Time zone: {timeZoneLabel(zone)}
        </span>
      </span>
    </span>
  );
}

interface StandaloneTimePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className?: string | undefined;
  readonly element: Extract<InputElementData, { readonly type: "timepicker" }>;
  readonly medium: boolean;
  readonly onPick: (value: string) => void;
  readonly stretch: boolean;
}

function StandaloneTimePicker({
  "aria-labelledby": ariaLabelledBy,
  className,
  element,
  medium,
  onPick,
  stretch,
}: StandaloneTimePickerProps): ReactElement {
  const [picked, setPicked] = useState<string | undefined>(undefined);
  return (
    <TimePicker
      aria-labelledby={ariaLabelledBy}
      className={className}
      full={stretch}
      onPick={(value) => {
        setPicked(value);
        onPick(value);
      }}
      placeholder={element.placeholder?.text ?? "Select a time"}
      value={picked ?? element.initial_time}
      variant={medium ? "medium" : "small"}
    />
  );
}

interface StandaloneDatePickerProps {
  readonly "aria-labelledby"?: string | undefined;
  readonly className?: string | undefined;
  readonly element: Extract<InputElementData, { readonly type: "datepicker" }>;
  /** Input-block fields (36px) print the long date and can be cleared. */
  readonly formField: boolean;
  readonly medium: boolean;
  readonly onPick: (value: string) => void;
  readonly stretch: boolean;
}

function StandaloneDatePicker({
  "aria-labelledby": ariaLabelledBy,
  className,
  element,
  formField,
  medium,
  onPick,
  stretch,
}: StandaloneDatePickerProps): ReactElement {
  // null records an explicit "Clear selection".
  const [picked, setPicked] = useState<CalendarDate | null | undefined>(undefined);
  const value = picked === undefined ? parseIsoDate(element.initial_date) : (picked ?? undefined);
  return (
    <DatePicker
      aria-labelledby={ariaLabelledBy}
      className={className}
      // Actions and accessories print MM/DD/YYYY; Slack's 36px input-block
      // fields print the long date and let a value be cleared from the calendar.
      label={formField && value !== undefined ? longDateLabel(value) : undefined}
      onClear={
        formField && value !== undefined
          ? () => {
              setPicked(null);
              onPick("");
            }
          : undefined
      }
      onPick={(date) => {
        setPicked(date);
        onPick(isoDate(date));
      }}
      placeholder={element.placeholder?.text ?? "Select a date"}
      stretch={stretch}
      value={value}
      variant={medium ? "medium" : "small"}
    />
  );
}

export function InputElement(props: InputElementProps): ReactElement {
  const { blockId, element } = props;
  const { onAction } = useBlockKitContext();
  const { confirmed, dialog } = useConfirmation();
  const emit = (value: string): void => {
    const raw: unknown = element;
    if (!isRecord(raw)) {
      return;
    }
    const actionId = raw["action_id"];
    const type = raw["type"];
    confirmed(raw["confirm"], () => {
      if (typeof actionId === "string" && typeof type === "string") {
        onAction?.({
          actionId,
          type,
          value,
          ...(blockId === undefined ? {} : { blockId }),
        });
      }
    });
  };
  return (
    <>
      <InputControl {...props} emit={emit} />
      {dialog}
    </>
  );
}

interface InputControlProps extends InputElementProps {
  readonly emit: (value: string) => void;
}

function InputControl({
  "aria-labelledby": ariaLabelledBy,
  className,
  element,
  emit,
  fill = false,
  path = "element",
  placement = "input",
  size = "small",
}: InputControlProps): ReactElement {
  if (!isRenderableInput(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const medium = size === "medium";
  const sx = stylex.props(styles.input, medium && styles.inputMedium);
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
    case "datepicker":
      return (
        <StandaloneDatePicker
          aria-labelledby={ariaLabelledBy}
          className={className}
          element={element}
          formField={medium && placement === "input"}
          medium={medium}
          onPick={emit}
          stretch={fill || placement === "input"}
        />
      );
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
    case "timepicker":
      return (
        <StandaloneTimePicker
          aria-labelledby={ariaLabelledBy}
          className={className}
          element={element}
          medium={medium}
          onPick={emit}
          stretch={fill || placement === "input"}
        />
      );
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
