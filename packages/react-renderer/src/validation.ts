import {
  ACTION_ELEMENTS_MAX,
  ACTION_ID_MAX_CHARS,
  ALERT_TEXT_MAX_CHARS,
  BLOCK_ID_MAX_CHARS,
  BUTTON_TEXT_MAX_CHARS,
  BUTTON_URL_MAX_CHARS,
  BUTTON_VALUE_MAX_CHARS,
  CARD_ACTIONS_MAX,
  CARD_BODY_MAX_CHARS,
  CARD_TITLE_MAX_CHARS,
  CAROUSEL_CARDS_MAX,
  CHART_AXIS_LABEL_MAX_CHARS,
  CHART_LABEL_MAX_CHARS,
  CHART_POINTS_MAX,
  CHART_SEGMENTS_MAX,
  CHART_SERIES_MAX,
  CHART_TITLE_MAX_CHARS,
  CONTAINER_CHILDREN_MAX,
  CONTAINER_CHILD_TYPES,
  CONTAINER_TITLE_MAX_CHARS,
  CONTEXT_ACTION_ELEMENTS_MAX,
  CONTEXT_ELEMENTS_MAX,
  DATA_TABLE_MAX_CHARS,
  DATA_TABLE_MAX_ROWS,
  DATA_TABLE_PAGE_SIZE_MAX,
  HEADER_LEVEL_MAX,
  HEADER_TEXT_MAX_CHARS,
  IMAGE_ALT_MAX_CHARS,
  IMAGE_TITLE_MAX_CHARS,
  IMAGE_URL_MAX_CHARS,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MESSAGE_MAX_BLOCKS,
  PLAIN_TEXT_INPUT_LENGTH_MAX,
  PLAIN_TEXT_INPUT_MAX_LENGTH_MIN,
  PLAIN_TEXT_INPUT_MIN_LENGTH_MIN,
  RICH_TEXT_LIST_INDENT_MAX,
  SECTION_FIELD_MAX_CHARS,
  SECTION_FIELDS_MAX,
  SECTION_TEXT_MAX_CHARS,
  TABLE_MAX_CHARS,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS,
  TEXT_OBJECT_MAX_CHARS,
  VIEW_MAX_BLOCKS,
} from "./constants.js";
import {
  isValidIanaTimeZone,
  isValidSlackDate,
  isValidSlackTime,
  isValidSlackTimestamp,
} from "./date-time.js";
import { BlockKitInvariantError } from "./errors.js";
import type { BlockKitInvariantCode } from "./errors.js";
import { isSlackRichTextColor } from "./rich-text-color.js";
import { isRecord } from "./runtime.js";
import type { UnknownRecord } from "./runtime.js";
import type {
  BlockKitData,
  BlockKitInput,
  BlockKitPayload,
  BlockKitSurface,
  RenderableBlock,
} from "./types.js";

interface StringRules {
  readonly allowEmpty?: boolean;
  readonly max?: number;
}

interface NumberRules {
  readonly integer?: boolean;
  readonly max?: number;
  readonly min?: number;
}

function fail(code: BlockKitInvariantCode, path: string, message: string): never {
  throw new BlockKitInvariantError(message, { code, path });
}

function invariant(
  condition: boolean,
  code: BlockKitInvariantCode,
  path: string,
  message: string,
): asserts condition {
  if (!condition) {
    fail(code, path, message);
  }
}

function assertRecord(value: unknown, path: string): asserts value is UnknownRecord {
  invariant(isRecord(value), "invalid_type", path, "expected an object");
}

function assertArray(value: unknown, path: string): asserts value is readonly unknown[] {
  invariant(Array.isArray(value), "invalid_type", path, "expected an array");
}

function assertString(
  value: unknown,
  path: string,
  rules: StringRules = {},
): asserts value is string {
  invariant(typeof value === "string", "invalid_type", path, "expected a string");
  if (rules.allowEmpty !== true) {
    invariant(value.length > 0, "invalid_value", path, "must not be empty");
  }
  if (rules.max !== undefined) {
    invariant(
      value.length <= rules.max,
      "limit_exceeded",
      path,
      `must contain at most ${String(rules.max)} characters`,
    );
  }
}

function assertOptionalString(value: unknown, path: string, rules: StringRules = {}): void {
  if (value !== undefined) {
    assertString(value, path, rules);
  }
}

function assertOptionalSlackDate(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  assertString(value, path);
  invariant(
    isValidSlackDate(value),
    "invalid_value",
    path,
    "must be a real date in YYYY-MM-DD format",
  );
}

function assertOptionalSlackTime(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  assertString(value, path);
  invariant(
    isValidSlackTime(value),
    "invalid_value",
    path,
    "must be a time in HH:mm format from 00:00 through 23:59",
  );
}

function assertOptionalSlackTimestamp(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  assertNumber(value, path, { integer: true });
  invariant(
    isValidSlackTimestamp(value),
    "invalid_value",
    path,
    "must be a 10-digit Unix timestamp in seconds",
  );
}

function assertOptionalIanaTimeZone(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  assertString(value, path);
  invariant(
    isValidIanaTimeZone(value),
    "invalid_value",
    path,
    "must be a valid IANA timezone identifier",
  );
}

function assertNumber(
  value: unknown,
  path: string,
  rules: NumberRules = {},
): asserts value is number {
  invariant(
    typeof value === "number" && Number.isFinite(value),
    "invalid_type",
    path,
    "expected a finite number",
  );
  if (rules.integer === true) {
    invariant(Number.isInteger(value), "invalid_value", path, "expected an integer");
  }
  if (rules.min !== undefined) {
    invariant(value >= rules.min, "invalid_value", path, `must be at least ${String(rules.min)}`);
  }
  if (rules.max !== undefined) {
    invariant(value <= rules.max, "invalid_value", path, `must be at most ${String(rules.max)}`);
  }
}

function assertOptionalBoolean(value: unknown, path: string): void {
  if (value !== undefined) {
    invariant(typeof value === "boolean", "invalid_type", path, "expected a boolean");
  }
}

function assertType(record: UnknownRecord, expected: string, path: string): void {
  invariant(record["type"] === expected, "invalid_value", `${path}.type`, `expected "${expected}"`);
}

function assertOneOf(
  value: unknown,
  allowed: readonly string[],
  path: string,
): asserts value is string {
  assertString(value, path);
  invariant(
    allowed.includes(value),
    "invalid_value",
    path,
    `expected one of: ${allowed.join(", ")}`,
  );
}

function assertBlockBase(record: UnknownRecord, path: string): void {
  assertString(record["type"], `${path}.type`);
  assertOptionalString(record["block_id"], `${path}.block_id`, { max: BLOCK_ID_MAX_CHARS });
}

export function assertTextObjectData(
  value: unknown,
  path: string = "text",
  max: number = TEXT_OBJECT_MAX_CHARS,
): void {
  assertRecord(value, path);
  assertOneOf(value["type"], ["plain_text", "mrkdwn"], `${path}.type`);
  assertString(value["text"], `${path}.text`, { max });
  if (value["type"] === "plain_text") {
    assertOptionalBoolean(value["emoji"], `${path}.emoji`);
    invariant(
      value["verbatim"] === undefined,
      "invalid_value",
      `${path}.verbatim`,
      "verbatim is only legal on mrkdwn text",
    );
  } else {
    assertOptionalBoolean(value["verbatim"], `${path}.verbatim`);
    invariant(
      value["emoji"] === undefined,
      "invalid_value",
      `${path}.emoji`,
      "emoji is only legal on plain_text",
    );
  }
}

function assertPlainText(value: unknown, path: string, max = TEXT_OBJECT_MAX_CHARS): void {
  assertTextObjectData(value, path, max);
  invariant(
    isRecord(value) && value["type"] === "plain_text",
    "invalid_value",
    `${path}.type`,
    'expected "plain_text"',
  );
}

function assertSlackFile(value: unknown, path: string): void {
  assertRecord(value, path);
  const hasId = value["id"] !== undefined;
  const hasUrl = value["url"] !== undefined;
  invariant(hasId !== hasUrl, "invalid_value", path, "must contain exactly one of id or url");
  if (hasId) {
    assertString(value["id"], `${path}.id`);
  }
  if (hasUrl) {
    assertString(value["url"], `${path}.url`, { max: IMAGE_URL_MAX_CHARS });
  }
}

export function assertImageElementData(value: unknown, path: string = "element"): void {
  assertRecord(value, path);
  assertType(value, "image", path);
  assertString(value["alt_text"], `${path}.alt_text`, { max: IMAGE_ALT_MAX_CHARS });
  const hasUrl = value["image_url"] !== undefined;
  const hasFile = value["slack_file"] !== undefined;
  invariant(
    hasUrl !== hasFile,
    "invalid_value",
    path,
    "must contain exactly one of image_url or slack_file",
  );
  if (hasUrl) {
    assertString(value["image_url"], `${path}.image_url`, { max: IMAGE_URL_MAX_CHARS });
  }
  if (hasFile) {
    assertSlackFile(value["slack_file"], `${path}.slack_file`);
  }
}

function assertOption(value: unknown, path: string): void {
  assertRecord(value, path);
  assertTextObjectData(value["text"], `${path}.text`, BUTTON_TEXT_MAX_CHARS);
  assertOptionalString(value["value"], `${path}.value`, { max: BUTTON_TEXT_MAX_CHARS });
  assertOptionalString(value["url"], `${path}.url`, { max: BUTTON_URL_MAX_CHARS });
  if (value["description"] !== undefined) {
    assertPlainText(value["description"], `${path}.description`, BUTTON_TEXT_MAX_CHARS);
  }
}

function assertOptions(value: unknown, path: string, max: number): void {
  assertArray(value, path);
  invariant(value.length > 0, "missing_field", path, "must contain at least one option");
  invariant(
    value.length <= max,
    "limit_exceeded",
    path,
    `must contain at most ${String(max)} options`,
  );
  value.forEach((option, index) => {
    assertOption(option, `${path}[${String(index)}]`);
  });
}

function assertActionMetadata(record: UnknownRecord, path: string): void {
  assertOptionalString(record["action_id"], `${path}.action_id`, { max: ACTION_ID_MAX_CHARS });
}

function assertPlaceholder(record: UnknownRecord, path: string): void {
  if (record["placeholder"] !== undefined) {
    assertPlainText(record["placeholder"], `${path}.placeholder`, HEADER_TEXT_MAX_CHARS);
  }
}

function assertButton(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "button", path);
  assertActionMetadata(value, path);
  assertPlainText(value["text"], `${path}.text`, BUTTON_TEXT_MAX_CHARS);
  assertOptionalString(value["url"], `${path}.url`, { max: BUTTON_URL_MAX_CHARS });
  assertOptionalString(value["value"], `${path}.value`, { max: BUTTON_VALUE_MAX_CHARS });
  assertOptionalString(value["accessibility_label"], `${path}.accessibility_label`, {
    max: BUTTON_TEXT_MAX_CHARS,
  });
  if (value["style"] !== undefined) {
    assertOneOf(value["style"], ["primary", "danger"], `${path}.style`);
  }
}

function assertStaticSelect(record: UnknownRecord, path: string): void {
  const hasOptions = record["options"] !== undefined;
  const hasGroups = record["option_groups"] !== undefined;
  invariant(
    hasOptions !== hasGroups,
    "invalid_value",
    path,
    "must contain exactly one of options or option_groups",
  );
  if (hasOptions) {
    assertOptions(record["options"], `${path}.options`, 100);
  }
  if (hasGroups) {
    assertArray(record["option_groups"], `${path}.option_groups`);
    invariant(
      record["option_groups"].length <= 100,
      "limit_exceeded",
      `${path}.option_groups`,
      "must contain at most 100 groups",
    );
    record["option_groups"].forEach((group, index) => {
      const groupPath = `${path}.option_groups[${String(index)}]`;
      assertRecord(group, groupPath);
      assertPlainText(group["label"], `${groupPath}.label`, BUTTON_TEXT_MAX_CHARS);
      assertOptions(group["options"], `${groupPath}.options`, 100);
    });
  }
}

export function assertInteractiveElementData(value: unknown, path: string = "element"): void {
  assertRecord(value, path);
  assertString(value["type"], `${path}.type`);
  assertActionMetadata(value, path);
  assertPlaceholder(value, path);

  switch (value["type"]) {
    case "button":
      assertButton(value, path);
      return;
    case "checkboxes":
    case "radio_buttons":
      assertOptions(value["options"], `${path}.options`, 10);
      return;
    case "overflow":
      assertOptions(value["options"], `${path}.options`, 5);
      return;
    case "static_select":
    case "multi_static_select":
      assertStaticSelect(value, path);
      return;
    case "external_select":
    case "multi_external_select":
      if (value["min_query_length"] !== undefined) {
        assertNumber(value["min_query_length"], `${path}.min_query_length`, {
          integer: true,
          min: 0,
        });
      }
      return;
    case "users_select":
    case "multi_users_select":
    case "conversations_select":
    case "multi_conversations_select":
    case "channels_select":
    case "multi_channels_select":
      return;
    case "datepicker":
      assertOptionalSlackDate(value["initial_date"], `${path}.initial_date`);
      return;
    case "datetimepicker":
      assertOptionalSlackTimestamp(value["initial_date_time"], `${path}.initial_date_time`);
      return;
    case "timepicker":
      assertOptionalSlackTime(value["initial_time"], `${path}.initial_time`);
      assertOptionalIanaTimeZone(value["timezone"], `${path}.timezone`);
      return;
    case "plain_text_input":
    case "email_text_input":
    case "url_text_input":
    case "number_input":
      assertOptionalString(value["initial_value"], `${path}.initial_value`, {
        allowEmpty: true,
      });
      if (value["type"] === "plain_text_input") {
        assertOptionalBoolean(value["multiline"], `${path}.multiline`);
        if (value["min_length"] !== undefined) {
          assertNumber(value["min_length"], `${path}.min_length`, {
            integer: true,
            min: PLAIN_TEXT_INPUT_MIN_LENGTH_MIN,
            max: PLAIN_TEXT_INPUT_LENGTH_MAX,
          });
        }
        if (value["max_length"] !== undefined) {
          assertNumber(value["max_length"], `${path}.max_length`, {
            integer: true,
            min: PLAIN_TEXT_INPUT_MAX_LENGTH_MIN,
            max: PLAIN_TEXT_INPUT_LENGTH_MAX,
          });
        }
      }
      if (value["type"] === "number_input") {
        invariant(
          typeof value["is_decimal_allowed"] === "boolean",
          "missing_field",
          `${path}.is_decimal_allowed`,
          "expected a boolean",
        );
        assertOptionalString(value["min_value"], `${path}.min_value`);
        assertOptionalString(value["max_value"], `${path}.max_value`);
      }
      return;
    case "rich_text_input":
      if (value["initial_value"] !== undefined) {
        assertRichTextBlockData(value["initial_value"], `${path}.initial_value`);
      }
      return;
    case "file_input":
      if (value["max_files"] !== undefined) {
        assertNumber(value["max_files"], `${path}.max_files`, {
          integer: true,
          min: 1,
          max: 10,
        });
      }
      return;
    case "workflow_button":
      assertPlainText(value["text"], `${path}.text`, BUTTON_TEXT_MAX_CHARS);
      assertRecord(value["workflow"], `${path}.workflow`);
      assertRecord(value["workflow"]["trigger"], `${path}.workflow.trigger`);
      assertString(value["workflow"]["trigger"]["url"], `${path}.workflow.trigger.url`);
      return;
    default:
      fail("unsupported_element", `${path}.type`, `unsupported element "${value["type"]}"`);
  }
}

function assertRichTextStyle(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  assertRecord(value, path);
  for (const key of ["bold", "code", "italic", "strike", "underline"]) {
    assertOptionalBoolean(value[key], `${path}.${key}`);
  }
}

function assertRichTextInline(value: unknown, path: string): void {
  assertRecord(value, path);
  assertString(value["type"], `${path}.type`);
  assertRichTextStyle(value["style"], `${path}.style`);

  switch (value["type"]) {
    case "text":
      assertString(value["text"], `${path}.text`, { allowEmpty: true });
      return;
    case "link":
      assertString(value["url"], `${path}.url`);
      assertOptionalString(value["text"], `${path}.text`, { allowEmpty: true });
      return;
    case "emoji":
      assertString(value["name"], `${path}.name`);
      assertOptionalString(value["unicode"], `${path}.unicode`);
      return;
    case "user":
      assertString(value["user_id"], `${path}.user_id`);
      return;
    case "usergroup":
      assertString(value["usergroup_id"], `${path}.usergroup_id`);
      return;
    case "channel":
      assertString(value["channel_id"], `${path}.channel_id`);
      return;
    case "team":
      assertString(value["team_id"], `${path}.team_id`);
      return;
    case "broadcast":
      assertOneOf(value["range"], ["here", "channel", "everyone"], `${path}.range`);
      return;
    case "date":
      assertNumber(value["timestamp"], `${path}.timestamp`, { integer: true, min: 0 });
      assertString(value["format"], `${path}.format`);
      return;
    case "color":
      assertString(value["value"], `${path}.value`);
      invariant(
        isSlackRichTextColor(value["value"]),
        "invalid_value",
        `${path}.value`,
        "expected a six-digit hex color",
      );
      return;
    case "citation":
      assertRecord(value["details"], `${path}.details`);
      assertOptionalString(value["url"], `${path}.url`);
      assertOptionalString(value["text"], `${path}.text`, { allowEmpty: true });
      return;
    case "attachment_mention":
    case "canvas":
    case "canvas_message_unfurl":
    case "canvas_user_mention":
    case "file":
    case "list_record":
    case "message_mention":
    case "salesforce_data_field":
    case "tag":
    case "work_object_mention":
    case "workflow_mention":
      invariant(
        Object.keys(value).length > 1,
        "missing_field",
        path,
        `${value["type"]} must contain its reference fields`,
      );
      return;
    default:
      fail(
        "unsupported_element",
        `${path}.type`,
        `unsupported rich text element "${value["type"]}"`,
      );
  }
}

function assertRichTextInlineArray(value: unknown, path: string): void {
  assertArray(value, path);
  value.forEach((element, index) => {
    assertRichTextInline(element, `${path}[${String(index)}]`);
  });
}

export function assertRichTextBlockData(value: unknown, path: string = "block"): void {
  assertRecord(value, path);
  assertType(value, "rich_text", path);
  assertBlockBase(value, path);
  assertArray(value["elements"], `${path}.elements`);

  value["elements"].forEach((element, index) => {
    const elementPath = `${path}.elements[${String(index)}]`;
    assertRecord(element, elementPath);
    assertString(element["type"], `${elementPath}.type`);
    switch (element["type"]) {
      case "rich_text_section":
      case "rich_text_quote":
        assertRichTextInlineArray(element["elements"], `${elementPath}.elements`);
        return;
      case "rich_text_list":
        assertOneOf(element["style"], ["bullet", "ordered"], `${elementPath}.style`);
        if (element["indent"] !== undefined) {
          assertNumber(element["indent"], `${elementPath}.indent`, {
            integer: true,
            min: 0,
            max: RICH_TEXT_LIST_INDENT_MAX,
          });
        }
        if (element["offset"] !== undefined) {
          assertNumber(element["offset"], `${elementPath}.offset`, { integer: true, min: 0 });
        }
        assertArray(element["elements"], `${elementPath}.elements`);
        element["elements"].forEach((section, sectionIndex) => {
          const sectionPath = `${elementPath}.elements[${String(sectionIndex)}]`;
          assertRecord(section, sectionPath);
          assertType(section, "rich_text_section", sectionPath);
          assertRichTextInlineArray(section["elements"], `${sectionPath}.elements`);
        });
        return;
      case "rich_text_preformatted":
        // Slack accepts the full inline union here (user/channel/emoji/date/…)
        // and renders non-text inlines as plain code text — do not over-reject.
        assertRichTextInlineArray(element["elements"], `${elementPath}.elements`);
        assertOptionalString(element["language"], `${elementPath}.language`);
        return;
      default:
        fail(
          "unsupported_element",
          `${elementPath}.type`,
          `unsupported rich text container "${element["type"]}"`,
        );
    }
  });
}

function assertSectionBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "section", path);
  assertBlockBase(value, path);
  const hasText = value["text"] !== undefined;
  const hasFields = value["fields"] !== undefined;
  invariant(hasText || hasFields, "missing_field", path, "requires text or fields");
  if (hasText) {
    assertTextObjectData(value["text"], `${path}.text`, SECTION_TEXT_MAX_CHARS);
  }
  if (hasFields) {
    assertArray(value["fields"], `${path}.fields`);
    invariant(
      value["fields"].length > 0 && value["fields"].length <= SECTION_FIELDS_MAX,
      "limit_exceeded",
      `${path}.fields`,
      `must contain 1–${String(SECTION_FIELDS_MAX)} text objects`,
    );
    value["fields"].forEach((field, index) => {
      assertTextObjectData(field, `${path}.fields[${String(index)}]`, SECTION_FIELD_MAX_CHARS);
    });
  }
  if (value["accessory"] !== undefined) {
    assertRecord(value["accessory"], `${path}.accessory`);
    if (value["accessory"]["type"] === "image") {
      assertImageElementData(value["accessory"], `${path}.accessory`);
    } else {
      assertInteractiveElementData(value["accessory"], `${path}.accessory`);
      invariant(
        ![
          "datetimepicker",
          "file_input",
          "plain_text_input",
          "email_text_input",
          "url_text_input",
          "number_input",
          "rich_text_input",
        ].includes(String(value["accessory"]["type"])),
        "invalid_value",
        `${path}.accessory.type`,
        "element is not legal as a section accessory",
      );
    }
  }
  assertOptionalBoolean(value["expand"], `${path}.expand`);
}

function assertHeaderBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "header", path);
  assertBlockBase(value, path);
  assertPlainText(value["text"], `${path}.text`, HEADER_TEXT_MAX_CHARS);
  if (value["level"] !== undefined) {
    assertNumber(value["level"], `${path}.level`, {
      integer: true,
      min: 1,
      max: HEADER_LEVEL_MAX,
    });
  }
}

function assertImageBlock(value: unknown, path: string): void {
  assertImageElementData(value, path);
  assertRecord(value, path);
  assertBlockBase(value, path);
  if (value["title"] !== undefined) {
    assertPlainText(value["title"], `${path}.title`, IMAGE_TITLE_MAX_CHARS);
  }
}

function assertContextBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "context", path);
  assertBlockBase(value, path);
  assertArray(value["elements"], `${path}.elements`);
  invariant(
    value["elements"].length > 0 && value["elements"].length <= CONTEXT_ELEMENTS_MAX,
    "limit_exceeded",
    `${path}.elements`,
    `must contain 1–${String(CONTEXT_ELEMENTS_MAX)} elements`,
  );
  value["elements"].forEach((element, index) => {
    const elementPath = `${path}.elements[${String(index)}]`;
    assertRecord(element, elementPath);
    if (element["type"] === "image") {
      assertImageElementData(element, elementPath);
    } else {
      assertTextObjectData(element, elementPath);
    }
  });
}

function assertActionsBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "actions", path);
  assertBlockBase(value, path);
  assertArray(value["elements"], `${path}.elements`);
  invariant(
    value["elements"].length > 0 && value["elements"].length <= ACTION_ELEMENTS_MAX,
    "limit_exceeded",
    `${path}.elements`,
    `must contain 1–${String(ACTION_ELEMENTS_MAX)} elements`,
  );
  value["elements"].forEach((element, index) => {
    const elementPath = `${path}.elements[${String(index)}]`;
    assertInteractiveElementData(element, elementPath);
    assertRecord(element, elementPath);
    invariant(
      [
        "button",
        "checkboxes",
        "datepicker",
        "datetimepicker",
        "external_select",
        "multi_external_select",
        "users_select",
        "multi_users_select",
        "conversations_select",
        "multi_conversations_select",
        "channels_select",
        "multi_channels_select",
        "static_select",
        "multi_static_select",
        "overflow",
        "radio_buttons",
        "timepicker",
        "workflow_button",
        "rich_text_input",
      ].includes(String(element["type"])),
      "invalid_value",
      `${elementPath}.type`,
      "element is not legal inside an actions block",
    );
  });
}

function assertInputBlock(value: unknown, surface: BlockKitSurface, path: string): void {
  assertRecord(value, path);
  assertType(value, "input", path);
  assertBlockBase(value, path);
  invariant(
    surface !== "message",
    "surface_mismatch",
    path,
    "input blocks are only legal on modal and home surfaces",
  );
  assertPlainText(value["label"], `${path}.label`, 2000);
  if (value["hint"] !== undefined) {
    assertPlainText(value["hint"], `${path}.hint`, 2000);
  }
  assertOptionalBoolean(value["optional"], `${path}.optional`);
  assertOptionalBoolean(value["dispatch_action"], `${path}.dispatch_action`);
  assertRecord(value["element"], `${path}.element`);
  const elementType = String(value["element"]["type"]);
  // Context-actions-only types are valid Block Kit elements, but
  // assertInteractiveElementData does not know them. Check placement first so
  // an input-block payload gets invalid_value, not unsupported_element.
  // https://docs.slack.dev/reference/block-kit/blocks/input-block
  const isContextActionsOnlyElement =
    elementType === "icon_button" || elementType === "feedback_buttons";
  invariant(
    !isContextActionsOnlyElement,
    "invalid_value",
    `${path}.element.type`,
    "element is not legal inside an input block",
  );
  assertInteractiveElementData(value["element"], `${path}.element`);
  const isInteractiveIllegalInInput =
    elementType === "button" ||
    elementType === "overflow" ||
    elementType === "workflow_button";
  invariant(
    !isInteractiveIllegalInInput,
    "invalid_value",
    `${path}.element.type`,
    "element is not legal inside an input block",
  );
  invariant(
    !(value["dispatch_action"] === true && value["element"]["type"] === "file_input"),
    "invalid_value",
    `${path}.dispatch_action`,
    "dispatch_action is incompatible with file_input",
  );
}

function tableCellTextLength(value: unknown): number {
  if (!isRecord(value)) {
    return 0;
  }
  if (value["type"] === "raw_text") {
    return typeof value["text"] === "string" ? value["text"].length : 0;
  }
  if (value["type"] === "raw_number") {
    if (typeof value["text"] === "string") {
      return value["text"].length;
    }
    return typeof value["value"] === "number" ? String(value["value"]).length : 0;
  }
  if (value["type"] === "rich_text" && Array.isArray(value["elements"])) {
    let count = 0;
    for (const container of value["elements"]) {
      if (!isRecord(container) || !Array.isArray(container["elements"])) {
        continue;
      }
      for (const inline of container["elements"]) {
        if (isRecord(inline)) {
          if (typeof inline["text"] === "string") {
            count += inline["text"].length;
          } else if (typeof inline["url"] === "string") {
            count += inline["url"].length;
          }
        }
      }
    }
    return count;
  }
  return 0;
}

function assertTableCell(value: unknown, path: string, allowRichText: boolean): void {
  assertRecord(value, path);
  assertString(value["type"], `${path}.type`);
  switch (value["type"]) {
    case "raw_text":
      assertString(value["text"], `${path}.text`);
      return;
    case "raw_number":
      assertNumber(value["value"], `${path}.value`);
      assertOptionalString(value["text"], `${path}.text`);
      return;
    case "rich_text":
      invariant(allowRichText, "invalid_value", path, "rich_text is not legal in this row");
      assertRichTextBlockData(value, path);
      return;
    default:
      fail("invalid_value", `${path}.type`, `unsupported table cell "${value["type"]}"`);
  }
}

function assertRows(
  value: unknown,
  path: string,
  maxRows: number,
  maxChars: number,
  richHeader: boolean,
): number {
  assertArray(value, path);
  invariant(value.length > 0, "missing_field", path, "must contain at least one row");
  invariant(
    value.length <= maxRows,
    "limit_exceeded",
    path,
    `must contain at most ${String(maxRows)} rows`,
  );
  let columnCount: number | undefined;
  let characterCount = 0;
  value.forEach((row, rowIndex) => {
    const rowPath = `${path}[${String(rowIndex)}]`;
    assertArray(row, rowPath);
    invariant(
      row.length > 0 && row.length <= TABLE_MAX_COLUMNS,
      "limit_exceeded",
      rowPath,
      `must contain 1–${String(TABLE_MAX_COLUMNS)} cells`,
    );
    if (columnCount === undefined) {
      columnCount = row.length;
    } else {
      invariant(
        row.length === columnCount,
        "invalid_value",
        rowPath,
        "all table rows must contain the same number of cells",
      );
    }
    row.forEach((cell, columnIndex) => {
      assertTableCell(cell, `${rowPath}[${String(columnIndex)}]`, richHeader || rowIndex !== 0);
      characterCount += tableCellTextLength(cell);
    });
  });
  invariant(
    characterCount <= maxChars,
    "limit_exceeded",
    path,
    `cell content must contain at most ${String(maxChars)} characters`,
  );
  return columnCount ?? 0;
}

function assertTableBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "table", path);
  assertBlockBase(value, path);
  assertRows(value["rows"], `${path}.rows`, TABLE_MAX_ROWS, TABLE_MAX_CHARS, true);
  if (value["column_settings"] !== undefined) {
    assertArray(value["column_settings"], `${path}.column_settings`);
    invariant(
      value["column_settings"].length <= TABLE_MAX_COLUMNS,
      "limit_exceeded",
      `${path}.column_settings`,
      `must contain at most ${String(TABLE_MAX_COLUMNS)} entries`,
    );
    value["column_settings"].forEach((setting, index) => {
      if (setting === null) {
        return;
      }
      const settingPath = `${path}.column_settings[${String(index)}]`;
      assertRecord(setting, settingPath);
      if (setting["align"] !== undefined) {
        assertOneOf(setting["align"], ["left", "center", "right"], `${settingPath}.align`);
      }
      assertOptionalBoolean(setting["is_wrapped"], `${settingPath}.is_wrapped`);
    });
  }
}

function assertDataTableBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "data_table", path);
  assertBlockBase(value, path);
  assertString(value["caption"], `${path}.caption`);
  const columnCount = assertRows(
    value["rows"],
    `${path}.rows`,
    DATA_TABLE_MAX_ROWS,
    DATA_TABLE_MAX_CHARS,
    false,
  );
  assertArray(value["rows"], `${path}.rows`);
  invariant(
    value["rows"].length >= 2,
    "invalid_value",
    `${path}.rows`,
    "requires a header row and at least one data row",
  );
  if (value["page_size"] !== undefined) {
    assertNumber(value["page_size"], `${path}.page_size`, {
      integer: true,
      min: 1,
      max: DATA_TABLE_PAGE_SIZE_MAX,
    });
  }
  if (value["row_header_column_index"] !== undefined) {
    assertNumber(value["row_header_column_index"], `${path}.row_header_column_index`, {
      integer: true,
      min: 0,
      max: columnCount - 1,
    });
  }
}

function assertChartBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "data_visualization", path);
  assertBlockBase(value, path);
  assertString(value["title"], `${path}.title`, { max: CHART_TITLE_MAX_CHARS });
  assertRecord(value["chart"], `${path}.chart`);
  assertString(value["chart"]["type"], `${path}.chart.type`);
  if (value["chart"]["type"] === "pie") {
    assertArray(value["chart"]["segments"], `${path}.chart.segments`);
    invariant(
      value["chart"]["segments"].length > 0 &&
        value["chart"]["segments"].length <= CHART_SEGMENTS_MAX,
      "limit_exceeded",
      `${path}.chart.segments`,
      `must contain 1–${String(CHART_SEGMENTS_MAX)} segments`,
    );
    value["chart"]["segments"].forEach((segment, index) => {
      const segmentPath = `${path}.chart.segments[${String(index)}]`;
      assertRecord(segment, segmentPath);
      assertString(segment["label"], `${segmentPath}.label`, { max: CHART_LABEL_MAX_CHARS });
      assertNumber(segment["value"], `${segmentPath}.value`, { min: Number.EPSILON });
    });
    return;
  }
  assertOneOf(value["chart"]["type"], ["bar", "area", "line"], `${path}.chart.type`);
  assertArray(value["chart"]["series"], `${path}.chart.series`);
  invariant(
    value["chart"]["series"].length > 0 && value["chart"]["series"].length <= CHART_SERIES_MAX,
    "limit_exceeded",
    `${path}.chart.series`,
    `must contain 1–${String(CHART_SERIES_MAX)} series`,
  );
  assertRecord(value["chart"]["axis_config"], `${path}.chart.axis_config`);
  assertArray(value["chart"]["axis_config"]["categories"], `${path}.chart.axis_config.categories`);
  invariant(
    value["chart"]["axis_config"]["categories"].length > 0 &&
      value["chart"]["axis_config"]["categories"].length <= CHART_POINTS_MAX,
    "limit_exceeded",
    `${path}.chart.axis_config.categories`,
    `must contain 1–${String(CHART_POINTS_MAX)} categories`,
  );
  const categories = new Set<string>();
  value["chart"]["axis_config"]["categories"].forEach((category, index) => {
    const categoryPath = `${path}.chart.axis_config.categories[${String(index)}]`;
    assertString(category, categoryPath, {
      max: CHART_LABEL_MAX_CHARS,
    });
    invariant(
      !categories.has(category),
      "invalid_value",
      categoryPath,
      "axis categories must be unique",
    );
    categories.add(category);
  });
  assertOptionalString(
    value["chart"]["axis_config"]["x_label"],
    `${path}.chart.axis_config.x_label`,
    {
      max: CHART_AXIS_LABEL_MAX_CHARS,
    },
  );
  assertOptionalString(
    value["chart"]["axis_config"]["y_label"],
    `${path}.chart.axis_config.y_label`,
    {
      max: CHART_AXIS_LABEL_MAX_CHARS,
    },
  );
  const names = new Set<string>();
  value["chart"]["series"].forEach((series, seriesIndex) => {
    const seriesPath = `${path}.chart.series[${String(seriesIndex)}]`;
    assertRecord(series, seriesPath);
    assertString(series["name"], `${seriesPath}.name`, { max: CHART_LABEL_MAX_CHARS });
    invariant(
      !names.has(series["name"]),
      "duplicate_id",
      `${seriesPath}.name`,
      "series names must be unique",
    );
    names.add(series["name"]);
    assertArray(series["data"], `${seriesPath}.data`);
    invariant(
      series["data"].length > 0 && series["data"].length <= CHART_POINTS_MAX,
      "limit_exceeded",
      `${seriesPath}.data`,
      `must contain 1–${String(CHART_POINTS_MAX)} points`,
    );
    invariant(
      series["data"].length === categories.size,
      "invalid_value",
      `${seriesPath}.data`,
      "must provide exactly one point per axis category",
    );
    const pointLabels = new Set<string>();
    series["data"].forEach((point, pointIndex) => {
      const pointPath = `${seriesPath}.data[${String(pointIndex)}]`;
      assertRecord(point, pointPath);
      assertString(point["label"], `${pointPath}.label`, { max: CHART_LABEL_MAX_CHARS });
      invariant(
        categories.has(point["label"]),
        "invalid_value",
        `${pointPath}.label`,
        "must match an axis category",
      );
      invariant(
        !pointLabels.has(point["label"]),
        "invalid_value",
        `${pointPath}.label`,
        "point labels must be unique within a series",
      );
      pointLabels.add(point["label"]);
      assertNumber(point["value"], `${pointPath}.value`);
    });
  });
}

function assertCardBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "card", path);
  assertBlockBase(value, path);
  invariant(
    value["hero_image"] !== undefined ||
      value["title"] !== undefined ||
      value["actions"] !== undefined ||
      value["body"] !== undefined,
    "missing_field",
    path,
    "requires at least one of hero_image, title, actions, or body",
  );
  if (value["hero_image"] !== undefined) {
    assertImageElementData(value["hero_image"], `${path}.hero_image`);
  }
  if (value["icon"] !== undefined) {
    assertImageElementData(value["icon"], `${path}.icon`);
  }
  invariant(
    !(value["icon"] !== undefined && value["slack_icon"] !== undefined),
    "invalid_value",
    path,
    "icon and slack_icon are mutually exclusive",
  );
  if (value["slack_icon"] !== undefined) {
    assertRecord(value["slack_icon"], `${path}.slack_icon`);
    assertType(value["slack_icon"], "icon", `${path}.slack_icon`);
    assertString(value["slack_icon"]["name"], `${path}.slack_icon.name`);
  }
  for (const key of ["title", "subtitle"] as const) {
    if (value[key] !== undefined) {
      assertTextObjectData(value[key], `${path}.${key}`, CARD_TITLE_MAX_CHARS);
    }
  }
  for (const key of ["body", "subtext"] as const) {
    if (value[key] !== undefined) {
      assertTextObjectData(value[key], `${path}.${key}`, CARD_BODY_MAX_CHARS);
    }
  }
  if (value["actions"] !== undefined) {
    assertArray(value["actions"], `${path}.actions`);
    invariant(
      value["actions"].length > 0 && value["actions"].length <= CARD_ACTIONS_MAX,
      "limit_exceeded",
      `${path}.actions`,
      `must contain 1–${String(CARD_ACTIONS_MAX)} buttons`,
    );
    value["actions"].forEach((action, index) => {
      assertButton(action, `${path}.actions[${String(index)}]`);
    });
  }
}

function assertCarouselBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "carousel", path);
  assertBlockBase(value, path);
  assertArray(value["elements"], `${path}.elements`);
  invariant(
    value["elements"].length > 0 && value["elements"].length <= CAROUSEL_CARDS_MAX,
    "limit_exceeded",
    `${path}.elements`,
    `must contain 1–${String(CAROUSEL_CARDS_MAX)} cards`,
  );
  value["elements"].forEach((card, index) => {
    assertCardBlock(card, `${path}.elements[${String(index)}]`);
  });
}

function assertAlertBlock(value: unknown, surface: BlockKitSurface, path: string): void {
  assertRecord(value, path);
  assertType(value, "alert", path);
  assertBlockBase(value, path);
  invariant(
    surface === "modal",
    "surface_mismatch",
    path,
    "alert blocks are only legal on modal surfaces",
  );
  assertTextObjectData(value["text"], `${path}.text`, ALERT_TEXT_MAX_CHARS);
  if (value["level"] !== undefined) {
    assertOneOf(
      value["level"],
      ["default", "info", "warning", "error", "success"],
      `${path}.level`,
    );
  }
}

function assertContextActionsBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "context_actions", path);
  assertBlockBase(value, path);
  assertArray(value["elements"], `${path}.elements`);
  invariant(
    value["elements"].length > 0 && value["elements"].length <= CONTEXT_ACTION_ELEMENTS_MAX,
    "limit_exceeded",
    `${path}.elements`,
    `must contain 1–${String(CONTEXT_ACTION_ELEMENTS_MAX)} elements`,
  );
  value["elements"].forEach((element, index) => {
    const elementPath = `${path}.elements[${String(index)}]`;
    assertRecord(element, elementPath);
    assertActionMetadata(element, elementPath);
    if (element["type"] === "icon_button") {
      assertOneOf(element["icon"], ["trash"], `${elementPath}.icon`);
      assertPlainText(element["text"], `${elementPath}.text`, BUTTON_TEXT_MAX_CHARS);
      assertOptionalString(element["value"], `${elementPath}.value`, {
        max: BUTTON_VALUE_MAX_CHARS,
      });
      return;
    }
    invariant(
      element["type"] === "feedback_buttons",
      "unsupported_element",
      `${elementPath}.type`,
      "context_actions only accepts icon_button or feedback_buttons",
    );
    for (const key of ["positive_button", "negative_button"] as const) {
      const buttonPath = `${elementPath}.${key}`;
      assertRecord(element[key], buttonPath);
      assertPlainText(element[key]["text"], `${buttonPath}.text`, BUTTON_TEXT_MAX_CHARS);
      assertString(element[key]["value"], `${buttonPath}.value`, {
        max: BUTTON_VALUE_MAX_CHARS,
      });
    }
  });
}

function assertTaskCardBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "task_card", path);
  assertBlockBase(value, path);
  assertString(value["task_id"], `${path}.task_id`);
  assertString(value["title"], `${path}.title`);
  assertOneOf(value["status"], ["pending", "in_progress", "complete", "error"], `${path}.status`);
  if (value["details"] !== undefined) {
    assertRichTextBlockData(value["details"], `${path}.details`);
  }
  if (value["output"] !== undefined) {
    assertRichTextBlockData(value["output"], `${path}.output`);
  }
  if (value["sources"] !== undefined) {
    assertArray(value["sources"], `${path}.sources`);
    value["sources"].forEach((source, index) => {
      const sourcePath = `${path}.sources[${String(index)}]`;
      assertRecord(source, sourcePath);
      assertType(source, "url", sourcePath);
      assertString(source["url"], `${sourcePath}.url`);
      assertString(source["text"], `${sourcePath}.text`);
    });
  }
}

function assertPlanBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "plan", path);
  assertBlockBase(value, path);
  assertString(value["title"], `${path}.title`);
  if (value["tasks"] !== undefined) {
    assertArray(value["tasks"], `${path}.tasks`);
    value["tasks"].forEach((task, index) => {
      assertTaskCardBlock(task, `${path}.tasks[${String(index)}]`);
    });
  }
}

function assertContainerBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "container", path);
  assertBlockBase(value, path);
  invariant(
    value["title"] !== undefined || value["rich_text_title"] !== undefined,
    "missing_field",
    path,
    "requires title or rich_text_title",
  );
  if (value["title"] !== undefined) {
    assertPlainText(value["title"], `${path}.title`, CONTAINER_TITLE_MAX_CHARS);
  }
  if (value["rich_text_title"] !== undefined) {
    assertRichTextBlockData(value["rich_text_title"], `${path}.rich_text_title`);
  }
  if (value["subtitle"] !== undefined) {
    assertPlainText(value["subtitle"], `${path}.subtitle`, CONTAINER_TITLE_MAX_CHARS);
  }
  if (value["icon"] !== undefined) {
    assertImageElementData(value["icon"], `${path}.icon`);
  }
  if (value["width"] !== undefined) {
    assertOneOf(value["width"], ["narrow", "standard", "wide", "full"], `${path}.width`);
  }
  assertOptionalBoolean(value["is_collapsible"], `${path}.is_collapsible`);
  assertOptionalBoolean(value["default_collapsed"], `${path}.default_collapsed`);
  assertOptionalBoolean(value["has_header_divider"], `${path}.has_header_divider`);
  invariant(
    !(value["default_collapsed"] === true && value["is_collapsible"] !== true),
    "invalid_value",
    `${path}.default_collapsed`,
    "requires is_collapsible to be true",
  );
  assertArray(value["child_blocks"], `${path}.child_blocks`);
  invariant(
    value["child_blocks"].length > 0 && value["child_blocks"].length <= CONTAINER_CHILDREN_MAX,
    "limit_exceeded",
    `${path}.child_blocks`,
    `must contain 1–${String(CONTAINER_CHILDREN_MAX)} child blocks`,
  );
  value["child_blocks"].forEach((child, index) => {
    const childPath = `${path}.child_blocks[${String(index)}]`;
    assertRecord(child, childPath);
    assertString(child["type"], `${childPath}.type`);
    invariant(
      Object.hasOwn(CONTAINER_CHILD_TYPES, child["type"]),
      "invalid_value",
      `${childPath}.type`,
      `"${child["type"]}" is not legal inside a container`,
    );
    assertRenderableBlock(child, "message", childPath);
  });
}

function assertFileBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "file", path);
  assertBlockBase(value, path);
  invariant(value["source"] === "remote", "invalid_value", `${path}.source`, 'expected "remote"');
  assertString(value["external_id"], `${path}.external_id`);
}

function assertVideoBlock(value: unknown, path: string): void {
  assertRecord(value, path);
  assertType(value, "video", path);
  assertBlockBase(value, path);
  assertString(value["video_url"], `${path}.video_url`);
  assertString(value["thumbnail_url"], `${path}.thumbnail_url`);
  assertString(value["alt_text"], `${path}.alt_text`, { max: IMAGE_ALT_MAX_CHARS });
  assertPlainText(value["title"], `${path}.title`, 199);
  if (value["description"] !== undefined) {
    assertPlainText(value["description"], `${path}.description`, 199);
  }
  assertOptionalString(value["author_name"], `${path}.author_name`, { max: 49 });
}

function assertMessageOnly(surface: BlockKitSurface, path: string, type: string): void {
  invariant(
    surface === "message",
    "surface_mismatch",
    path,
    `${type} blocks are only documented for message surfaces`,
  );
}

export function assertRenderableBlock(
  value: unknown,
  surface: BlockKitSurface = "message",
  path: string = "block",
): asserts value is RenderableBlock {
  assertRecord(value, path);
  assertBlockBase(value, path);

  switch (value["type"]) {
    case "actions":
      assertActionsBlock(value, path);
      return;
    case "alert":
      assertAlertBlock(value, surface, path);
      return;
    case "card":
      assertMessageOnly(surface, path, value["type"]);
      assertCardBlock(value, path);
      return;
    case "carousel":
      assertMessageOnly(surface, path, value["type"]);
      assertCarouselBlock(value, path);
      return;
    case "container":
      assertMessageOnly(surface, path, value["type"]);
      assertContainerBlock(value, path);
      return;
    case "context":
      assertContextBlock(value, path);
      return;
    case "context_actions":
      assertMessageOnly(surface, path, value["type"]);
      assertContextActionsBlock(value, path);
      return;
    case "data_table":
      assertMessageOnly(surface, path, value["type"]);
      assertDataTableBlock(value, path);
      return;
    case "data_visualization":
      assertMessageOnly(surface, path, value["type"]);
      assertChartBlock(value, path);
      return;
    case "divider":
      assertType(value, "divider", path);
      return;
    case "file":
      assertMessageOnly(surface, path, value["type"]);
      assertFileBlock(value, path);
      return;
    case "header":
      assertHeaderBlock(value, path);
      return;
    case "image":
      assertImageBlock(value, path);
      return;
    case "input":
      assertInputBlock(value, surface, path);
      return;
    case "markdown":
      assertMessageOnly(surface, path, value["type"]);
      assertString(value["text"], `${path}.text`, { max: MARKDOWN_CUMULATIVE_MAX_CHARS });
      return;
    case "plan":
      assertMessageOnly(surface, path, value["type"]);
      assertPlanBlock(value, path);
      return;
    case "rich_text":
      assertRichTextBlockData(value, path);
      return;
    case "section":
      assertSectionBlock(value, path);
      return;
    case "table":
      assertMessageOnly(surface, path, value["type"]);
      assertTableBlock(value, path);
      return;
    case "task_card":
      assertMessageOnly(surface, path, value["type"]);
      assertTaskCardBlock(value, path);
      return;
    case "video":
      assertVideoBlock(value, path);
      return;
    default:
      fail("unsupported_block", `${path}.type`, `unsupported block "${String(value["type"])}"`);
  }
}

export function assertBlockType(
  value: unknown,
  expected: RenderableBlock["type"],
  surface: BlockKitSurface = "message",
  path: string = "block",
): void {
  assertRenderableBlock(value, surface, path);
  invariant(value.type === expected, "invalid_value", `${path}.type`, `expected "${expected}"`);
}

function blocksFromData(value: unknown, path: string): readonly unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  assertRecord(value, path);
  assertArray(value["blocks"], `${path}.blocks`);
  return value["blocks"];
}

export function assertBlockKitData(
  value: unknown,
  surface: BlockKitSurface = "message",
  path: string = "data",
): asserts value is BlockKitData {
  const blockListPath = Array.isArray(value) ? path : `${path}.blocks`;
  const blocks = blocksFromData(value, path);
  const maxBlocks = surface === "message" ? MESSAGE_MAX_BLOCKS : VIEW_MAX_BLOCKS;
  invariant(
    blocks.length <= maxBlocks,
    "limit_exceeded",
    blockListPath,
    `${surface} surfaces accept at most ${String(maxBlocks)} blocks`,
  );

  let markdownCharacters = 0;
  let tableCharacters = 0;
  let dataTableCharacters = 0;
  const blockIds = new Set<string>();

  blocks.forEach((block, index) => {
    const blockPath = `${blockListPath}[${String(index)}]`;
    assertRenderableBlock(block, surface, blockPath);
    if (block.block_id !== undefined) {
      invariant(
        !blockIds.has(block.block_id),
        "duplicate_id",
        `${blockPath}.block_id`,
        `"${block.block_id}" is already used in this payload`,
      );
      blockIds.add(block.block_id);
    }
    if (block.type === "markdown") {
      markdownCharacters += block.text.length;
    } else if (block.type === "table") {
      for (const row of block.rows) {
        for (const cell of row) {
          tableCharacters += tableCellTextLength(cell);
        }
      }
    } else if (block.type === "data_table") {
      for (const row of block.rows) {
        for (const cell of row) {
          dataTableCharacters += tableCellTextLength(cell);
        }
      }
    }
  });

  invariant(
    markdownCharacters <= MARKDOWN_CUMULATIVE_MAX_CHARS,
    "limit_exceeded",
    blockListPath,
    `markdown blocks exceed the cumulative ${String(MARKDOWN_CUMULATIVE_MAX_CHARS)} character limit`,
  );
  invariant(
    tableCharacters <= TABLE_MAX_CHARS,
    "limit_exceeded",
    blockListPath,
    `table cells exceed the cumulative ${String(TABLE_MAX_CHARS)} character limit`,
  );
  invariant(
    dataTableCharacters <= DATA_TABLE_MAX_CHARS,
    "limit_exceeded",
    blockListPath,
    `data_table cells exceed the cumulative ${String(DATA_TABLE_MAX_CHARS)} character limit`,
  );
}

export function parseBlockKitData(
  input: BlockKitInput,
  surface: BlockKitSurface = "message",
): BlockKitData {
  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input) as unknown;
    } catch {
      throw new BlockKitInvariantError("expected valid JSON", {
        code: "invalid_json",
        path: "data",
      });
    }
  }
  assertBlockKitData(value, surface);
  return value;
}

export function blocksOf(data: BlockKitData): readonly RenderableBlock[] {
  return isBlockKitPayload(data) ? data.blocks : data;
}

function isBlockKitPayload(data: BlockKitData): data is BlockKitPayload {
  // Array.isArray does not narrow `readonly RenderableBlock[]` on BlockKitData,
  // so a predicate is required (`data.blocks` / returning `data` both fail).
  return !Array.isArray(data);
}
