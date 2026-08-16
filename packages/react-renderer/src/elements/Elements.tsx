import * as stylex from "@stylexjs/stylex";
import { useEffect, useId, useState, type ChangeEvent, type ReactElement } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import {
  CalendarIcon,
  ChevronDownIcon,
  ClockIcon,
  ImageIcon,
  LinkIcon,
  MailIcon,
} from "../icons.js";
import { discriminator, IMAGE_FALLBACK_LABEL, imageAccessibleName, isRecord } from "../runtime.js";
import { safeHref, safeImageSrc } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import { Mrkdwn } from "../text/Mrkdwn.js";
import type { ButtonElementData, ImageElementData, InteractiveElementData } from "../types.js";
import { useConfirmGate } from "./ConfirmDialog.js";
import {
  confirmOf,
  isRenderableButton,
  isRenderableChoiceGroup,
  isRenderableInput,
  isRenderableSelect,
  isSelected,
  numberInputBound,
  optionValue,
  selectRenderModel,
  textInputInitialValue,
  wantsInitialFocus,
  type SelectElementData,
  type SingleSelectElementData,
} from "./element-support.js";
import { FileInputControl } from "./FileInputControl.js";
import { MultiSelectElement } from "./MultiSelectElement.js";
import { OverflowElement } from "./OverflowElement.js";
import { RichTextComposer } from "./RichTextComposer.js";
import { UnhandledElement } from "./UnhandledElement.js";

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
  const gate = useConfirmGate();
  if (!isRenderableButton(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(
    styles.button,
    element.style === "primary" && styles.buttonPrimary,
    element.style === "danger" && styles.buttonDanger,
  );
  const fire = (): void => {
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
  const hasConfirm = isRecord(element.confirm);
  if (href !== undefined) {
    return (
      <>
        <a
          {...sx}
          aria-label={element.accessibility_label}
          className={joinClassNames(sx.className, className)}
          href={href}
          onClick={(event) => {
            if (!hasConfirm) {
              fire();
              return;
            }
            // The confirm dialog must intercept navigation; resume it only
            // after the confirm button is pressed.
            event.preventDefault();
            gate.request(element.confirm, () => {
              fire();
              window.location.assign(href);
            });
          }}
          rel="noreferrer"
        >
          {element.text.text}
        </a>
        {gate.dialog}
      </>
    );
  }
  return (
    <>
      <button
        {...sx}
        aria-label={element.accessibility_label}
        className={joinClassNames(sx.className, className)}
        onClick={() => {
          gate.request(element.confirm, fire);
        }}
        type="button"
      >
        {element.text.text}
      </button>
      {gate.dialog}
    </>
  );
}

type WorkflowButtonData = Extract<InteractiveElementData, { readonly type: "workflow_button" }>;

interface WorkflowButtonElementProps {
  readonly className?: string | undefined;
  readonly element: WorkflowButtonData;
}

/**
 * workflow_button renders with full button chrome (style variants,
 * accessibility label, confirm dialog). Clicking runs a link trigger inside
 * Slack; a preview has no workflow runtime and the element carries no
 * action_id, so confirm is the only client-side behavior.
 */
function WorkflowButtonElement({ className, element }: WorkflowButtonElementProps): ReactElement {
  const gate = useConfirmGate();
  if (!isRenderableButton(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(
    styles.button,
    element.style === "primary" && styles.buttonPrimary,
    element.style === "danger" && styles.buttonDanger,
  );
  return (
    <>
      <button
        {...sx}
        aria-label={element.accessibility_label}
        className={joinClassNames(sx.className, className)}
        onClick={() => {
          gate.request(element.confirm, () => undefined);
        }}
        type="button"
      >
        {element.text.text}
      </button>
      {gate.dialog}
    </>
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
  const gate = useConfirmGate();
  const [chosen, setChosen] = useState<readonly string[] | undefined>(undefined);
  if (!isRenderableChoiceGroup(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(styles.choiceGroup);
  const initialSelected =
    element.type === "checkboxes"
      ? element.initial_options
      : element.initial_option === undefined
        ? undefined
        : [element.initial_option];
  // Controlled selection: a denied confirm dialog must leave the ticks
  // unchanged, which uncontrolled inputs cannot roll back.
  const selectedValues =
    chosen ??
    element.options.flatMap((option, index) =>
      isSelected(option, initialSelected) ? [optionValue(option, index)] : [],
    );
  const focusFirst = wantsInitialFocus(element);

  const toggle = (value: string): void => {
    const nextSet = new Set(element.type === "checkboxes" ? selectedValues : []);
    if (nextSet.has(value)) {
      nextSet.delete(value);
    } else {
      nextSet.add(value);
    }
    // Report in option order (matching the payload's options array), not
    // click order.
    const next = element.options.flatMap((option, index) =>
      nextSet.has(optionValue(option, index)) ? [optionValue(option, index)] : [],
    );
    gate.request(confirmOf(element), () => {
      setChosen(next);
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          ...(blockId === undefined ? {} : { blockId }),
          ...(element.type === "checkboxes" ? { values: next } : { value }),
        });
      }
    });
  };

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
              autoFocus={focusFirst && index === 0}
              checked={selectedValues.includes(value)}
              name={groupName}
              onChange={() => {
                toggle(value);
              }}
              type={element.type === "checkboxes" ? "checkbox" : "radio"}
              value={value}
            />
            <span>
              {discriminator(option.text) === "mrkdwn" ? (
                <Mrkdwn inline text={option.text.text} />
              ) : (
                option.text.text
              )}
              {option.description === undefined ? null : (
                <span {...stylex.props(styles.smallText)}> {option.description.text}</span>
              )}
            </span>
          </label>
        );
      })}
      {gate.dialog}
    </fieldset>
  );
}

export interface SelectElementProps extends ActionElementProps {
  readonly element: SelectElementData;
}

/**
 * Dispatch: multi selects render Slack's token field, single selects the
 * pill dropdown. Junk that fails the shared guard degrades before either
 * branch mounts (the branches assume guarded data).
 */
export function SelectElement(props: SelectElementProps): ReactElement {
  const { className, element } = props;
  if (!isRenderableSelect(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  switch (element.type) {
    case "multi_channels_select":
    case "multi_conversations_select":
    case "multi_external_select":
    case "multi_static_select":
    case "multi_users_select":
      return <MultiSelectElement {...props} element={element} />;
    case "channels_select":
    case "conversations_select":
    case "external_select":
    case "static_select":
    case "users_select":
      return <SingleSelectElement {...props} element={element} />;
  }
  return assertNever(element);
}

interface SingleSelectElementProps extends ActionElementProps {
  readonly element: SingleSelectElementData;
}

function SingleSelectElement({
  "aria-labelledby": ariaLabelledBy,
  blockId,
  className,
  element,
}: SingleSelectElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const gate = useConfirmGate();
  const [pickedValue, setPickedValue] = useState<string | undefined>(undefined);
  const { choices, initialValues, label } = selectRenderModel(element);
  // Controlled value: a denied confirm dialog must snap the select back.
  const selectedValue = pickedValue ?? initialValues[0] ?? "";
  const onChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    const value = event.currentTarget.value;
    gate.request(confirmOf(element), () => {
      setPickedValue(value);
      if (element.action_id !== undefined) {
        onAction?.({
          actionId: element.action_id,
          type: element.type,
          value,
          ...(blockId === undefined ? {} : { blockId }),
        });
      }
    });
  };
  // appearance: none strips the native arrow, so single selects draw the
  // chevron Slack shows (Builder capture: 10×6px ink at the inline end).
  const wrapSx = stylex.props(styles.selectWrap);
  return (
    <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
      <select
        {...stylex.props(
          styles.select,
          styles.selectSingle,
          selectedValue === "" && styles.selectPlaceholder,
        )}
        aria-label={label}
        aria-labelledby={ariaLabelledBy}
        autoFocus={wantsInitialFocus(element)}
        onChange={onChange}
        value={selectedValue}
      >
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
      </select>
      <span {...stylex.props(styles.selectChevron)} aria-hidden="true">
        <ChevronDownIcon size={16} />
      </span>
      {gate.dialog}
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

function datePickerLabel(value: string | undefined): string {
  if (value === undefined) {
    return "Select a date";
  }
  return `${value.slice(5, 7)}/${value.slice(8, 10)}/${value.slice(0, 4)}`;
}

function timePickerLabel(value: string | undefined): string {
  if (value === undefined) {
    return "Select a time";
  }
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
  readonly autoFocus: boolean;
  readonly className: string | undefined;
  readonly initialDateTime: number | undefined;
  readonly onSelect: (value: string) => void;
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
  autoFocus,
  className,
  initialDateTime,
  onSelect,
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
  const rowSx = stylex.props(styles.dateTimeRow);
  const pillSx = stylex.props(styles.button, styles.picker, styles.pickerLarge);
  const iconSx = stylex.props(styles.pickerIcon, styles.pickerIconLarge);
  const chevronSx = stylex.props(styles.pickerChevron, styles.pickerChevronLarge);
  const timeChevronSx = stylex.props(
    styles.pickerChevron,
    styles.pickerChevronLarge,
    styles.pickerChevronLargeTime,
  );
  return (
    <span
      {...rowSx}
      aria-labelledby={ariaLabelledBy}
      className={joinClassNames(rowSx.className, className)}
      role="group"
    >
      <button
        {...pillSx}
        aria-label="Select a date"
        autoFocus={autoFocus}
        onClick={() => {
          onSelect(value);
        }}
        suppressHydrationWarning
        type="button"
      >
        <span {...iconSx} aria-hidden="true">
          <CalendarIcon size={16} />
        </span>
        {labels.date}
        <span {...chevronSx} aria-hidden="true">
          <ChevronDownIcon size={18} />
        </span>
      </button>
      <span {...stylex.props(styles.dateTimeColumn)}>
        <button
          {...pillSx}
          aria-label="Select a time"
          onClick={() => {
            onSelect(value);
          }}
          suppressHydrationWarning
          type="button"
        >
          <span {...iconSx} aria-hidden="true">
            <ClockIcon size={16} />
          </span>
          {labels.time}
          <span {...timeChevronSx} aria-hidden="true">
            <ChevronDownIcon size={18} />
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
  path = "element",
}: InputElementProps): ReactElement {
  const { onAction } = useBlockKitContext();
  const gate = useConfirmGate();
  if (!isRenderableInput(element)) {
    return <UnhandledElement className={className} element={element} />;
  }
  const sx = stylex.props(styles.input);
  const autoFocus = wantsInitialFocus(element);
  const fire = (value: string): void => {
    if (element.action_id !== undefined) {
      onAction?.({
        actionId: element.action_id,
        type: element.type,
        value,
        ...(blockId === undefined ? {} : { blockId }),
      });
    }
  };
  // Pickers are Confirmable; text inputs never carry confirm, so confirmOf
  // returns undefined there and the gate fires immediately.
  const emit = (value: string): void => {
    gate.request(confirmOf(element), () => {
      fire(value);
    });
  };
  const onChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    fire(event.currentTarget.value);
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
            autoFocus={autoFocus}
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
          autoFocus={autoFocus}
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
    case "url_text_input": {
      const iconSx = stylex.props(styles.input, styles.inputWithIcon);
      const wrapSx = stylex.props(styles.inputIconWrap);
      return (
        <span {...wrapSx} className={joinClassNames(wrapSx.className, className)}>
          <span {...stylex.props(styles.inputIcon)} aria-hidden="true">
            {element.type === "email_text_input" ? <MailIcon size={16} /> : <LinkIcon size={16} />}
          </span>
          <input
            {...iconSx}
            aria-labelledby={ariaLabelledBy}
            autoFocus={autoFocus}
            defaultValue={textInputInitialValue(element.initial_value)}
            onChange={onChange}
            placeholder={element.placeholder?.text}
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
          autoFocus={autoFocus}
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
        <>
          <button
            {...pickerSx}
            aria-label="Select a date"
            aria-labelledby={ariaLabelledBy}
            autoFocus={autoFocus}
            className={joinClassNames(pickerSx.className, className)}
            onClick={() => {
              emit(element.initial_date ?? "");
            }}
            type="button"
          >
            {/* Builder capture: calendar ink 13×13, chevron ink 9×6. */}
            <span {...stylex.props(styles.pickerIcon)} aria-hidden="true">
              <CalendarIcon size={14} />
            </span>
            {datePickerLabel(element.initial_date)}
            <span {...stylex.props(styles.pickerChevron)} aria-hidden="true">
              <ChevronDownIcon size={16} />
            </span>
          </button>
          {gate.dialog}
        </>
      );
    }
    case "datetimepicker":
      return (
        <>
          <DateTimePicker
            aria-labelledby={ariaLabelledBy}
            autoFocus={autoFocus}
            className={className}
            initialDateTime={element.initial_date_time}
            onSelect={emit}
          />
          {gate.dialog}
        </>
      );
    case "timepicker": {
      const pickerSx = stylex.props(styles.button, styles.picker, styles.pickerTime);
      return (
        <>
          <button
            {...pickerSx}
            aria-label="Select a time"
            aria-labelledby={ariaLabelledBy}
            autoFocus={autoFocus}
            className={joinClassNames(pickerSx.className, className)}
            onClick={() => {
              emit(element.initial_time ?? "");
            }}
            type="button"
          >
            <span {...stylex.props(styles.pickerIcon)} aria-hidden="true">
              <ClockIcon size={14} />
            </span>
            {timePickerLabel(element.initial_time)}
            <span {...stylex.props(styles.pickerChevron)} aria-hidden="true">
              <ChevronDownIcon size={16} />
            </span>
          </button>
          {gate.dialog}
        </>
      );
    }
    case "file_input":
      return (
        <FileInputControl
          aria-labelledby={ariaLabelledBy}
          blockId={blockId}
          className={className}
          element={element}
        />
      );
    case "rich_text_input":
      return (
        <RichTextComposer
          aria-labelledby={ariaLabelledBy}
          blockId={blockId}
          className={className}
          element={element}
          path={path}
        />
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
    case "workflow_button":
      return <WorkflowButtonElement className={className} element={element} />;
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
  }
  return assertNever(element);
}
