import { assertNever } from "../assert-never.js";
import {
  isValidIanaTimeZone,
  isValidSlackDate,
  isValidSlackTime,
  isValidSlackTimestamp,
} from "../date-time.js";
import { discriminator, isOptionalString, isRecord } from "../runtime.js";
import type { UnknownRecord } from "../runtime.js";
import type { InteractiveElementData, OptionData } from "../types.js";

/**
 * Render-path guards. Strict Slack-limit validation lives in validation.ts
 * as a standalone API and no longer runs during render (matching every
 * other component): each leaf gates only the fields it dereferences so
 * malformed runtime payloads degrade to <UnhandledElement /> instead of
 * crashing, while merely over-limit payloads still render.
 */
export function isPlainTextObject(value: unknown): boolean {
  return isRecord(value) && typeof value["text"] === "string";
}

export function isRenderableOption(value: unknown): boolean {
  return (
    isRecord(value) &&
    isPlainTextObject(value["text"]) &&
    isOptionalString(value["value"]) &&
    (value["description"] === undefined || isPlainTextObject(value["description"]))
  );
}

export function isOptionList(value: unknown): boolean {
  return Array.isArray(value) && value.every(isRenderableOption);
}

export function isStringList(value: unknown): boolean {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

export function hasRenderableButtonText(element: unknown): boolean {
  return isRecord(element) && isPlainTextObject(element["text"]);
}

export function isRenderableButton(element: unknown): boolean {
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
export function isRenderableChoiceGroup(element: unknown): boolean {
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
export function hasRenderablePlaceholder(element: UnknownRecord): boolean {
  return element["placeholder"] === undefined || isPlainTextObject(element["placeholder"]);
}

export function hasRenderableStaticOptions(element: UnknownRecord): boolean {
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
export function isRenderableSelect(element: unknown): boolean {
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
export function isRenderableInput(element: unknown): boolean {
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
      return hasRenderablePlaceholder(element);
    default:
      return false;
  }
}

/**
 * The optional confirm composition object, when present; safe on elements
 * whose type never carries one (returns undefined, which the confirm gate
 * treats as "fire immediately").
 */
export function confirmOf(element: unknown): unknown {
  return isRecord(element) ? element["confirm"] : undefined;
}

export function numberInputBound(value: unknown): string | number | undefined {
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function textInputInitialValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** True when the documented `focus_on_load` flag asks for initial focus. */
export function wantsInitialFocus(element: unknown): boolean {
  return isRecord(element) && element["focus_on_load"] === true;
}

export function optionValue(option: OptionData, index: number): string {
  return option.value ?? `${option.text.text}-${String(index)}`;
}

export function isSelected(
  option: OptionData,
  selected: readonly OptionData[] | undefined,
): boolean {
  return (
    selected?.some(
      (candidate) => candidate.value === option.value && candidate.text.text === option.text.text,
    ) ?? false
  );
}

export function selectionOptions(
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

export interface SelectChoice {
  readonly description: string | undefined;
  readonly label: string;
  readonly value: string;
}

export type SelectElementData = Extract<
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

export type SingleSelectElementData = Extract<
  SelectElementData,
  {
    readonly type:
      | "channels_select"
      | "conversations_select"
      | "external_select"
      | "static_select"
      | "users_select";
  }
>;

export type MultiSelectElementData = Extract<
  SelectElementData,
  {
    readonly type:
      | "multi_channels_select"
      | "multi_conversations_select"
      | "multi_external_select"
      | "multi_static_select"
      | "multi_users_select";
  }
>;

function optionChoices(options: readonly OptionData[]): readonly SelectChoice[] {
  return options.map((option, index) => ({
    description: option.description?.text,
    label: option.text.text,
    value: optionValue(option, index),
  }));
}

function identifierChoices(identifiers: readonly string[]): readonly SelectChoice[] {
  return identifiers.map((identifier) => ({
    description: undefined,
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

export function selectLabel(element: SelectElementData): string {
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

export interface SelectRenderModel {
  readonly choices: readonly SelectChoice[];
  readonly initialValues: readonly string[];
  readonly label: string;
  readonly multiple: boolean;
}

/**
 * Choices, initial values, and multi vs single in one exhaustive switch.
 * Label still comes from selectLabel (placeholder, then type defaults).
 */
export function selectRenderModel(element: SelectElementData): SelectRenderModel {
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

/**
 * Documented `max_selected_items` (minimum 1) on every multi select
 * (docs.slack.dev/reference/block-kit/block-elements/multi-select-menu-element).
 */
export function maxSelectedItems(element: MultiSelectElementData): number | undefined {
  const raw: unknown = element.max_selected_items;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 1 ? Math.trunc(raw) : undefined;
}
