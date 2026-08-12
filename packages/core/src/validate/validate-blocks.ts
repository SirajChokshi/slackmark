import type {
  Block,
  RichTextBlock,
  RichTextElement,
  RichTextInline,
  TableCell,
} from "../blocks/types.js";
import { isValidSlackHttpUrl, isValidSlackLinkUrl } from "../blocks/slack-url.js";
import { tableCellCharCount } from "../blocks/table-cell.js";
import {
  BLOCK_ID_MAX_CHARS,
  CHART_LABEL_MAX_CHARS,
  CHART_POINTS_MAX,
  CHART_SEGMENTS_MAX,
  CHART_SERIES_MAX,
  CHART_TITLE_MAX_CHARS,
  CONTAINER_CHILDREN_MAX,
  CONTAINER_TITLE_MAX_CHARS,
  CONTEXT_ELEMENTS_MAX,
  DATA_TABLE_CAPTION_MAX_CHARS,
  DATA_TABLE_CELL_CHARS_MAX,
  DATA_TABLE_MAX_DATA_ROWS,
  DATA_VISUALIZATION_MAX_PER_MESSAGE,
  HEADER_LEVEL_MAX,
  HEADER_TEXT_MAX_CHARS,
  IMAGE_ALT_MAX_CHARS,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  RICH_TEXT_LIST_INDENT_MAX,
  SECTION_FIELDS_MAX,
  SECTION_FIELD_TEXT_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
  TABLE_CELL_CHARS_MAX,
  TABLE_CELL_MIN_CHARS,
  TABLE_MAX_COLS,
  TABLE_MAX_ROWS,
} from "../constants.js";

interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

declare const validatedBlocksBrand: unique symbol;

/**
 * A JSON-shaped block array that passed a bounded validation snapshot.
 * Mutating the value after validation invalidates this claim.
 */
export type ValidatedBlocks = ReadonlyArray<Block> & {
  readonly [validatedBlocksBrand]: true;
};

type UnknownRecord = Readonly<Record<string, unknown>>;

interface ValidationState {
  readonly issues: ValidationIssue[];
  readonly visiting: Set<object>;
  readonly snapshots: WeakMap<object, Map<Schema, unknown>>;
  nodes: number;
  work: number;
  halted: boolean;
  issueLimitReported: boolean;
  nodeLimitReported: boolean;
  workLimitReported: boolean;
}

interface StringSchema {
  readonly kind: "string";
  readonly allowed?: ReadonlyArray<string>;
}

interface NumberSchema {
  readonly kind: "number";
  readonly integer?: boolean;
  readonly min?: number;
  readonly max?: number;
}

interface BooleanSchema {
  readonly kind: "boolean";
}

interface ArraySchema {
  readonly kind: "array";
  readonly item: Schema;
  readonly min: number;
  readonly max: number;
  readonly emptyMessage: string;
  readonly oversizedMessage: string;
}

interface ObjectSchema {
  readonly kind: "object";
  readonly fields: Readonly<Record<string, FieldSchema>>;
  readonly check?: ObjectCheck;
}

interface UnionSchema {
  readonly kind: "union";
  readonly discriminator: string;
  readonly cases: Readonly<Record<string, ObjectSchema>>;
  readonly unsupportedMessage: string;
}

interface OptionalSchema {
  readonly optional: true;
  readonly schema: Schema;
}

type Schema =
  | StringSchema
  | NumberSchema
  | BooleanSchema
  | ArraySchema
  | ObjectSchema
  | UnionSchema;
type FieldSchema = Schema | OptionalSchema;
type ObjectCheck = (value: UnknownRecord, path: string, state: ValidationState) => void;

interface FieldRead {
  readonly ok: boolean;
  readonly present: boolean;
  readonly value: unknown;
}

interface CumulativeCounters {
  markdownChars: number;
  tableChars: number;
  dataTableChars: number;
  charts: number;
}

// Validator safety budgets, not Slack limits. They bound hostile breadth,
// shared DAG expansion, descriptor work, and diagnostic amplification.
const VALIDATION_NODE_MAX = 4_096;
const VALIDATION_WORK_MAX = 65_536;
const VALIDATION_ISSUE_MAX = 64;
const VALIDATION_ERROR_MAX_CHARS = 8_192;
const VALIDATION_ISSUE_TEXT_MAX_CHARS = 256;
const VALIDATION_COLLECTION_MAX = 1_000;

const STRING: StringSchema = { kind: "string" };
const BOOLEAN: BooleanSchema = { kind: "boolean" };
const FINITE_NUMBER: NumberSchema = { kind: "number" };
const INTEGER: NumberSchema = { kind: "number", integer: true };
const READ_FAILED: FieldRead = { ok: false, present: false, value: undefined };

const RICH_TEXT_STYLE_SCHEMA = objectSchema({
  bold: optional(BOOLEAN),
  italic: optional(BOOLEAN),
  strike: optional(BOOLEAN),
  code: optional(BOOLEAN),
  underline: optional(BOOLEAN),
});

const PLAIN_TEXT_SCHEMA = taggedSchema("plain_text", {
  text: STRING,
  emoji: optional(BOOLEAN),
});
const MRKDWN_TEXT_SCHEMA = taggedSchema("mrkdwn", {
  text: STRING,
  verbatim: optional(BOOLEAN),
});
const TEXT_OBJECT_SCHEMA = unionSchema(
  { plain_text: PLAIN_TEXT_SCHEMA, mrkdwn: MRKDWN_TEXT_SCHEMA },
  "unsupported text type",
);

const RICH_TEXT_INLINE_CASES: Readonly<Record<string, ObjectSchema>> = {
  text: taggedSchema("text", {
    text: STRING,
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  link: taggedSchema("link", {
    url: STRING,
    text: optional(STRING),
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  emoji: taggedSchema("emoji", {
    name: STRING,
    unicode: optional(STRING),
  }),
  user: taggedSchema("user", {
    user_id: STRING,
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  channel: taggedSchema("channel", {
    channel_id: STRING,
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  usergroup: taggedSchema("usergroup", {
    usergroup_id: STRING,
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  broadcast: taggedSchema("broadcast", {
    range: stringSchema(["here", "channel", "everyone"]),
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
  date: taggedSchema("date", {
    timestamp: INTEGER,
    format: STRING,
    url: optional(STRING),
    fallback: optional(STRING),
    style: optional(RICH_TEXT_STYLE_SCHEMA),
  }),
};
const RICH_TEXT_INLINE_SCHEMA = unionSchema(RICH_TEXT_INLINE_CASES, "unsupported rich_text inline");
const PREFORMATTED_INLINE_SCHEMA = unionSchema(
  {
    text: RICH_TEXT_INLINE_CASES["text"] as ObjectSchema,
    link: RICH_TEXT_INLINE_CASES["link"] as ObjectSchema,
  },
  "unsupported preformatted inline",
);

const RICH_TEXT_SECTION_SCHEMA = taggedSchema("rich_text_section", {
  elements: arraySchema(
    RICH_TEXT_INLINE_SCHEMA,
    1,
    VALIDATION_COLLECTION_MAX,
    "rich_text_section elements empty",
    "rich_text_section elements exceed validation safety limit",
  ),
});
const RICH_TEXT_QUOTE_SCHEMA = taggedSchema("rich_text_quote", {
  elements: arraySchema(
    RICH_TEXT_INLINE_SCHEMA,
    1,
    VALIDATION_COLLECTION_MAX,
    "rich_text_quote elements empty",
    "rich_text_quote elements exceed validation safety limit",
  ),
  border: optional(numberSchema(true, 0, 1)),
});
const RICH_TEXT_PREFORMATTED_SCHEMA = taggedSchema("rich_text_preformatted", {
  elements: arraySchema(
    PREFORMATTED_INLINE_SCHEMA,
    1,
    VALIDATION_COLLECTION_MAX,
    "rich_text_preformatted elements empty",
    "rich_text_preformatted elements exceed validation safety limit",
  ),
  border: optional(numberSchema(true, 0, 1)),
  language: optional(STRING),
});
const RICH_TEXT_LIST_SCHEMA = taggedSchema("rich_text_list", {
  style: stringSchema(["bullet", "ordered"]),
  elements: arraySchema(
    RICH_TEXT_SECTION_SCHEMA,
    1,
    VALIDATION_COLLECTION_MAX,
    "rich_text_list elements empty",
    "rich_text_list elements exceed validation safety limit",
  ),
  indent: optional(numberSchema(true, 0, RICH_TEXT_LIST_INDENT_MAX)),
  offset: optional(numberSchema(true, 0, Number.MAX_SAFE_INTEGER)),
  border: optional(numberSchema(true, 0, 1)),
});
const RICH_TEXT_ELEMENT_SCHEMA = unionSchema(
  {
    rich_text_section: RICH_TEXT_SECTION_SCHEMA,
    rich_text_quote: RICH_TEXT_QUOTE_SCHEMA,
    rich_text_preformatted: RICH_TEXT_PREFORMATTED_SCHEMA,
    rich_text_list: RICH_TEXT_LIST_SCHEMA,
  },
  "unsupported rich_text element",
);
const RICH_TEXT_BLOCK_SCHEMA = blockSchema("rich_text", {
  elements: arraySchema(
    RICH_TEXT_ELEMENT_SCHEMA,
    1,
    VALIDATION_COLLECTION_MAX,
    "rich_text elements empty",
    "rich_text elements exceed validation safety limit",
  ),
});

const HEADER_SCHEMA = blockSchema("header", {
  text: PLAIN_TEXT_SCHEMA,
  level: optional(numberSchema(true, 1, HEADER_LEVEL_MAX)),
});
const DIVIDER_SCHEMA = blockSchema("divider", {});
const SECTION_SCHEMA = blockSchema(
  "section",
  {
    text: optional(TEXT_OBJECT_SCHEMA),
    fields: optional(
      arraySchema(
        TEXT_OBJECT_SCHEMA,
        1,
        SECTION_FIELDS_MAX,
        "section fields empty",
        `section fields > ${String(SECTION_FIELDS_MAX)}`,
      ),
    ),
  },
  requireSectionContent,
);
const SLACK_FILE_SCHEMA = objectSchema(
  { id: optional(STRING), url: optional(STRING) },
  requireExactlyOneImageSource,
);
const IMAGE_SCHEMA = blockSchema(
  "image",
  {
    alt_text: STRING,
    title: optional(PLAIN_TEXT_SCHEMA),
    image_url: optional(STRING),
    slack_file: optional(SLACK_FILE_SCHEMA),
  },
  requireExactlyOneImageSource,
);
const CONTEXT_IMAGE_SCHEMA = taggedSchema("image", {
  image_url: STRING,
  alt_text: STRING,
});
const CONTEXT_ELEMENT_SCHEMA = unionSchema(
  {
    image: CONTEXT_IMAGE_SCHEMA,
    plain_text: PLAIN_TEXT_SCHEMA,
    mrkdwn: MRKDWN_TEXT_SCHEMA,
  },
  "unsupported context element",
);
const CONTEXT_SCHEMA = blockSchema("context", {
  elements: arraySchema(
    CONTEXT_ELEMENT_SCHEMA,
    1,
    CONTEXT_ELEMENTS_MAX,
    "context elements empty",
    `context elements > ${String(CONTEXT_ELEMENTS_MAX)}`,
  ),
});
const MARKDOWN_SCHEMA = blockSchema("markdown", { text: STRING });

const RAW_TEXT_CELL_SCHEMA = taggedSchema("raw_text", { text: STRING });
const RAW_NUMBER_CELL_SCHEMA = taggedSchema("raw_number", {
  value: FINITE_NUMBER,
  text: STRING,
});
const TABLE_CELL_SCHEMA = unionSchema(
  {
    raw_text: RAW_TEXT_CELL_SCHEMA,
    raw_number: RAW_NUMBER_CELL_SCHEMA,
    rich_text: RICH_TEXT_BLOCK_SCHEMA,
  },
  "unsupported table cell",
);
const TABLE_COLUMN_SETTING_SCHEMA = objectSchema({
  align: optional(stringSchema(["left", "center", "right"])),
  is_wrapped: optional(BOOLEAN),
});
const TABLE_SCHEMA = blockSchema("table", {
  rows: tableRowsSchema(TABLE_CELL_SCHEMA, TABLE_MAX_ROWS, "table"),
  column_settings: optional(
    arraySchema(
      TABLE_COLUMN_SETTING_SCHEMA,
      0,
      TABLE_MAX_COLS,
      "",
      `column_settings > ${String(TABLE_MAX_COLS)}`,
    ),
  ),
});
const DATA_TABLE_SCHEMA = blockSchema("data_table", {
  caption: STRING,
  rows: tableRowsSchema(TABLE_CELL_SCHEMA, DATA_TABLE_MAX_DATA_ROWS + 1, "data_table"),
  page_size: optional(numberSchema(true, 1, Number.MAX_SAFE_INTEGER)),
  row_header_column_index: optional(numberSchema(true, 0, TABLE_MAX_COLS - 1)),
});

const PIE_SEGMENT_SCHEMA = objectSchema({ label: STRING, value: FINITE_NUMBER });
const CHART_POINT_SCHEMA = objectSchema({ label: STRING, value: FINITE_NUMBER });
const CHART_SERIES_SCHEMA = objectSchema({
  name: STRING,
  data: arraySchema(
    CHART_POINT_SCHEMA,
    1,
    CHART_POINTS_MAX,
    "points empty",
    `points > ${String(CHART_POINTS_MAX)}`,
  ),
});
const AXIS_CONFIG_SCHEMA = objectSchema({
  categories: arraySchema(
    STRING,
    0,
    CHART_POINTS_MAX,
    "",
    `categories > ${String(CHART_POINTS_MAX)}`,
  ),
  x_label: optional(STRING),
  y_label: optional(STRING),
});
const PIE_CHART_SCHEMA = taggedSchema("pie", {
  segments: arraySchema(
    PIE_SEGMENT_SCHEMA,
    1,
    CHART_SEGMENTS_MAX,
    "pie segments empty",
    `pie segments > ${String(CHART_SEGMENTS_MAX)}`,
  ),
});
const CARTESIAN_CHART_FIELDS: Readonly<Record<string, FieldSchema>> = {
  series: arraySchema(
    CHART_SERIES_SCHEMA,
    1,
    CHART_SERIES_MAX,
    "series empty",
    `series > ${String(CHART_SERIES_MAX)}`,
  ),
  axis_config: AXIS_CONFIG_SCHEMA,
};
const CHART_SCHEMA = unionSchema(
  {
    pie: PIE_CHART_SCHEMA,
    bar: taggedSchema("bar", CARTESIAN_CHART_FIELDS),
    area: taggedSchema("area", CARTESIAN_CHART_FIELDS),
    line: taggedSchema("line", CARTESIAN_CHART_FIELDS),
  },
  "unsupported chart",
);
const DATA_VISUALIZATION_SCHEMA = blockSchema("data_visualization", {
  title: STRING,
  chart: CHART_SCHEMA,
});

const CONTAINER_CHILD_SCHEMA = unionSchema(
  {
    rich_text: RICH_TEXT_BLOCK_SCHEMA,
    header: HEADER_SCHEMA,
    divider: DIVIDER_SCHEMA,
    section: SECTION_SCHEMA,
    image: IMAGE_SCHEMA,
    context: CONTEXT_SCHEMA,
    table: TABLE_SCHEMA,
  },
  "unsupported container child",
);
const CONTAINER_SCHEMA = blockSchema("container", {
  title: optional(PLAIN_TEXT_SCHEMA),
  rich_text_title: optional(RICH_TEXT_BLOCK_SCHEMA),
  subtitle: optional(PLAIN_TEXT_SCHEMA),
  child_blocks: arraySchema(
    CONTAINER_CHILD_SCHEMA,
    1,
    CONTAINER_CHILDREN_MAX,
    "container children empty",
    `container children > ${String(CONTAINER_CHILDREN_MAX)}`,
  ),
  width: optional(stringSchema(["narrow", "standard", "wide", "full"])),
  is_collapsible: optional(BOOLEAN),
  default_collapsed: optional(BOOLEAN),
  has_header_divider: optional(BOOLEAN),
});

const BLOCK_SCHEMA = unionSchema(
  {
    rich_text: RICH_TEXT_BLOCK_SCHEMA,
    header: HEADER_SCHEMA,
    divider: DIVIDER_SCHEMA,
    section: SECTION_SCHEMA,
    image: IMAGE_SCHEMA,
    context: CONTEXT_SCHEMA,
    markdown: MARKDOWN_SCHEMA,
    table: TABLE_SCHEMA,
    data_table: DATA_TABLE_SCHEMA,
    data_visualization: DATA_VISUALIZATION_SCHEMA,
    container: CONTAINER_SCHEMA,
  },
  "unsupported block",
);
const BLOCKS_SCHEMA = arraySchema(
  BLOCK_SCHEMA,
  0,
  MAX_BLOCKS_PER_MESSAGE,
  "",
  `Too many blocks: maximum is ${String(MAX_BLOCKS_PER_MESSAGE)}`,
);

/**
 * Validate an unknown JSON-shaped value against slackmark's complete Block
 * union and documented Slack limits.
 */
export function validateBlocks(value: unknown): ValidatedBlocks {
  const state = createValidationState();
  const snapshot = validateSchema(value, BLOCKS_SCHEMA, "$", state);
  if (state.issues.length === 0 && snapshot !== undefined) {
    validateSemantics(snapshot as ReadonlyArray<Block>, state);
  }
  if (state.issues.length > 0) {
    throw validationError(state.issues);
  }
  return value as ValidatedBlocks;
}

function createValidationState(): ValidationState {
  return {
    issues: [],
    visiting: new Set<object>(),
    snapshots: new WeakMap<object, Map<Schema, unknown>>(),
    nodes: 0,
    work: 0,
    halted: false,
    issueLimitReported: false,
    nodeLimitReported: false,
    workLimitReported: false,
  };
}

function validateSchema(
  value: unknown,
  schema: Schema,
  path: string,
  state: ValidationState,
): unknown {
  if (state.halted) {
    return undefined;
  }
  switch (schema.kind) {
    case "string":
      return validateString(value, schema, path, state);
    case "number":
      return validateNumber(value, schema, path, state);
    case "boolean":
      if (typeof value !== "boolean") {
        addIssue(state, path, "expected boolean");
        return undefined;
      }
      return value;
    case "array":
      return validateArray(value, schema, path, state);
    case "object":
      return validateObject(value, schema, schema, path, state);
    case "union":
      return validateUnion(value, schema, path, state);
    default: {
      const exhaustive: never = schema;
      return exhaustive;
    }
  }
}

function validateString(
  value: unknown,
  schema: StringSchema,
  path: string,
  state: ValidationState,
): string | undefined {
  if (typeof value !== "string") {
    addIssue(state, path, "expected string");
    return undefined;
  }
  if (schema.allowed !== undefined && !schema.allowed.includes(value)) {
    addIssue(state, path, `unsupported value "${value}"`);
  }
  return value;
}

function validateNumber(
  value: unknown,
  schema: NumberSchema,
  path: string,
  state: ValidationState,
): number | undefined {
  // JSON has no negative zero; JSON.stringify(-0) becomes 0.
  if (typeof value !== "number" || !Number.isFinite(value) || Object.is(value, -0)) {
    addIssue(state, path, "expected finite number");
    return undefined;
  }
  if (
    (schema.integer === true && !Number.isSafeInteger(value)) ||
    (schema.min !== undefined && value < schema.min) ||
    (schema.max !== undefined && value > schema.max)
  ) {
    const min = schema.min ?? Number.MIN_SAFE_INTEGER;
    const max = schema.max ?? Number.MAX_SAFE_INTEGER;
    addIssue(state, path, `expected integer in ${String(min)}–${String(max)}`);
  }
  return value;
}

function validateArray(
  value: unknown,
  schema: ArraySchema,
  path: string,
  state: ValidationState,
): ReadonlyArray<unknown> | undefined {
  const array = arrayValue(value, path, state);
  if (array === undefined) {
    return undefined;
  }
  const cached = cachedSnapshot(array, schema, state);
  if (cached.found) {
    return cached.value as ReadonlyArray<unknown>;
  }
  if (!beginCompound(array, path, state)) {
    return undefined;
  }
  const output: unknown[] = [];
  try {
    const lengthRead = readOwn(array, "length", path, state);
    if (!lengthRead.ok || typeof lengthRead.value !== "number") {
      if (lengthRead.ok) {
        addIssue(state, `${path}.length`, "expected array length");
      }
      return output;
    }
    const length = lengthRead.value;
    if (!Number.isSafeInteger(length) || length < 0) {
      addIssue(state, `${path}.length`, "expected nonnegative integer");
      return output;
    }
    if (length < schema.min) {
      addIssue(state, path, schema.emptyMessage);
      return output;
    }
    if (length > schema.max) {
      addIssue(state, path, schema.oversizedMessage);
      return output;
    }
    for (let index = 0; index < length && !state.halted; index += 1) {
      const itemPath = `${path}[${String(index)}]`;
      const item = readOwn(array, String(index), path, state);
      output.push(
        validateSchema(
          item.ok && item.present ? item.value : undefined,
          schema.item,
          itemPath,
          state,
        ),
      );
    }
    return output;
  } finally {
    endCompound(array, schema, output, state);
  }
}

function validateUnion(
  value: unknown,
  schema: UnionSchema,
  path: string,
  state: ValidationState,
): UnknownRecord | undefined {
  const object = recordValue(value, path, state);
  if (object === undefined) {
    return undefined;
  }
  const read = readOwn(object, schema.discriminator, path, state);
  if (!read.ok) {
    return undefined;
  }
  if (!read.present || typeof read.value !== "string") {
    addIssue(state, `${path}.${schema.discriminator}`, "expected string");
    return undefined;
  }
  const selected = schema.cases[read.value];
  if (selected === undefined) {
    addIssue(
      state,
      `${path}.${schema.discriminator}`,
      `${schema.unsupportedMessage} "${read.value}"`,
    );
    return undefined;
  }
  return validateObject(object, selected, schema, path, state);
}

function validateObject(
  value: unknown,
  schema: ObjectSchema,
  cacheKey: Schema,
  path: string,
  state: ValidationState,
): UnknownRecord | undefined {
  const object = recordValue(value, path, state);
  if (object === undefined) {
    return undefined;
  }
  const cached = cachedSnapshot(object, cacheKey, state);
  if (cached.found) {
    return cached.value as UnknownRecord;
  }
  if (!beginCompound(object, path, state)) {
    return undefined;
  }
  const output: Record<string, unknown> = {};
  try {
    for (const [key, field] of Object.entries(schema.fields)) {
      if (state.halted) {
        break;
      }
      const read = readOwn(object, key, path, state);
      if (!read.ok) {
        continue;
      }
      const optionalField = isOptional(field);
      if (!read.present || (optionalField && read.value === undefined)) {
        if (!optionalField) {
          addIssue(state, `${path}.${key}`, `missing required ${schemaName(field)}`);
        }
        continue;
      }
      output[key] = validateSchema(
        read.value,
        optionalField ? field.schema : field,
        `${path}.${key}`,
        state,
      );
    }
    validateKnownFields(object, schema.fields, path, state);
    schema.check?.(output, path, state);
    return output;
  } finally {
    endCompound(object, cacheKey, output, state);
  }
}

function validateKnownFields(
  object: UnknownRecord,
  fields: Readonly<Record<string, FieldSchema>>,
  path: string,
  state: ValidationState,
): void {
  try {
    for (const key in object) {
      if (!spendWork(state, `${path}.${key}`)) {
        return;
      }
      if (Object.hasOwn(object, key) && !Object.hasOwn(fields, key)) {
        addIssue(state, `${path}.${key}`, "unsupported property");
      }
    }
  } catch {
    addIssue(state, path, "properties could not be enumerated");
  }
}

function recordValue(
  value: unknown,
  path: string,
  state: ValidationState,
): UnknownRecord | undefined {
  if (!spendWork(state, path)) {
    return undefined;
  }
  if (typeof value !== "object" || value === null) {
    addIssue(state, path, "expected object");
    return undefined;
  }
  try {
    if (Array.isArray(value)) {
      addIssue(state, path, "expected object");
      return undefined;
    }
    const prototype = Reflect.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      addIssue(state, path, "expected plain object");
      return undefined;
    }
  } catch {
    addIssue(state, path, "value could not be inspected");
    return undefined;
  }
  return value as UnknownRecord;
}

function arrayValue(
  value: unknown,
  path: string,
  state: ValidationState,
): ReadonlyArray<unknown> | undefined {
  if (!spendWork(state, path)) {
    return undefined;
  }
  try {
    if (!Array.isArray(value)) {
      addIssue(state, path, "expected array");
      return undefined;
    }
  } catch {
    addIssue(state, path, "value could not be inspected");
    return undefined;
  }
  return value as ReadonlyArray<unknown>;
}

function readOwn(object: object, key: string, path: string, state: ValidationState): FieldRead {
  if (!spendWork(state, `${path}.${key}`)) {
    return READ_FAILED;
  }
  let descriptor: PropertyDescriptor | undefined;
  try {
    descriptor = Reflect.getOwnPropertyDescriptor(object, key);
  } catch {
    addIssue(state, `${path}.${key}`, "property descriptor could not be read");
    return READ_FAILED;
  }
  if (descriptor === undefined) {
    return { ok: true, present: false, value: undefined };
  }
  if ("get" in descriptor || "set" in descriptor) {
    addIssue(state, `${path}.${key}`, "accessor properties are not supported");
    return READ_FAILED;
  }
  return { ok: true, present: true, value: descriptor.value };
}

function cachedSnapshot(
  object: object,
  schema: Schema,
  state: ValidationState,
): { readonly found: boolean; readonly value: unknown } {
  const bySchema = state.snapshots.get(object);
  return bySchema?.has(schema) === true
    ? { found: true, value: bySchema.get(schema) }
    : { found: false, value: undefined };
}

function beginCompound(object: object, path: string, state: ValidationState): boolean {
  if (state.visiting.has(object)) {
    addIssue(state, path, "cyclic block data");
    return false;
  }
  if (state.nodes >= VALIDATION_NODE_MAX) {
    if (!state.nodeLimitReported) {
      state.nodeLimitReported = true;
      addIssue(state, path, "validation node budget exceeded");
    }
    state.halted = true;
    return false;
  }
  state.nodes += 1;
  state.visiting.add(object);
  return true;
}

function endCompound(
  object: object,
  schema: Schema,
  snapshot: unknown,
  state: ValidationState,
): void {
  state.visiting.delete(object);
  let bySchema = state.snapshots.get(object);
  if (bySchema === undefined) {
    bySchema = new Map<Schema, unknown>();
    state.snapshots.set(object, bySchema);
  }
  bySchema.set(schema, snapshot);
}

function spendWork(state: ValidationState, path: string): boolean {
  if (state.halted) {
    return false;
  }
  if (state.work >= VALIDATION_WORK_MAX) {
    if (!state.workLimitReported) {
      state.workLimitReported = true;
      addIssue(state, path, "validation work budget exceeded");
    }
    state.halted = true;
    return false;
  }
  state.work += 1;
  return true;
}

function validateSemantics(blocks: ReadonlyArray<Block>, state: ValidationState): void {
  const counters: CumulativeCounters = {
    markdownChars: 0,
    tableChars: 0,
    dataTableChars: 0,
    charts: 0,
  };
  for (const [index, block] of blocks.entries()) {
    validateBlock(block, `blocks[${String(index)}]`, state, counters);
  }
  if (counters.markdownChars > MARKDOWN_CUMULATIVE_MAX_CHARS) {
    addIssue(
      state,
      "$",
      `markdown cumulative ${String(counters.markdownChars)} > ${String(MARKDOWN_CUMULATIVE_MAX_CHARS)}`,
    );
  }
  if (counters.tableChars > TABLE_CELL_CHARS_MAX) {
    addIssue(
      state,
      "$",
      `table chars ${String(counters.tableChars)} > ${String(TABLE_CELL_CHARS_MAX)}`,
    );
  }
  if (counters.dataTableChars > DATA_TABLE_CELL_CHARS_MAX) {
    addIssue(
      state,
      "$",
      `data_table chars ${String(counters.dataTableChars)} > ${String(DATA_TABLE_CELL_CHARS_MAX)}`,
    );
  }
  if (counters.charts > DATA_VISUALIZATION_MAX_PER_MESSAGE) {
    addIssue(
      state,
      "$",
      `charts ${String(counters.charts)} > ${String(DATA_VISUALIZATION_MAX_PER_MESSAGE)}`,
    );
  }
}

function validateBlock(
  block: Block,
  path: string,
  state: ValidationState,
  counters: CumulativeCounters,
): void {
  validateBlockId(block, path, state);
  switch (block.type) {
    case "rich_text":
      validateRichTextBlock(block, path, state);
      break;
    case "header":
      validateRequiredText(block.text.text, path, "header text", HEADER_TEXT_MAX_CHARS, state);
      break;
    case "divider":
      break;
    case "section":
      if (block.text !== undefined) {
        validateRequiredText(block.text.text, path, "section text", SECTION_TEXT_MAX_CHARS, state);
      }
      for (const [index, field] of (block.fields ?? []).entries()) {
        validateRequiredText(
          field.text,
          `${path}.fields[${String(index)}]`,
          "section field",
          SECTION_FIELD_TEXT_MAX_CHARS,
          state,
        );
      }
      break;
    case "image":
      validateRequiredText(block.alt_text, path, "image alt", IMAGE_ALT_MAX_CHARS, state);
      if (block.title !== undefined) {
        validateRequiredText(block.title.text, path, "image title", IMAGE_ALT_MAX_CHARS, state);
      }
      if (block.image_url !== undefined && !isValidSlackHttpUrl(block.image_url)) {
        addIssue(state, path, "image_url invalid");
      }
      if ("slack_file" in block) {
        if ("id" in block.slack_file && block.slack_file.id.trim().length === 0) {
          addIssue(state, path, "slack_file.id empty");
        }
        if ("url" in block.slack_file && !isValidSlackHttpUrl(block.slack_file.url)) {
          addIssue(state, path, "slack_file.url invalid");
        }
      }
      break;
    case "context":
      for (const [index, element] of block.elements.entries()) {
        const elementPath = `${path}.elements[${String(index)}]`;
        if (element.type === "image") {
          validateRequiredText(
            element.alt_text,
            elementPath,
            "context image alt",
            IMAGE_ALT_MAX_CHARS,
            state,
          );
          if (!isValidSlackHttpUrl(element.image_url)) {
            addIssue(state, elementPath, "context image_url invalid");
          }
        } else {
          validateRequiredText(
            element.text,
            elementPath,
            "context text",
            SECTION_TEXT_MAX_CHARS,
            state,
          );
        }
      }
      break;
    case "markdown":
      counters.markdownChars += block.text.length;
      if (block.text.length === 0) {
        addIssue(state, path, "markdown text empty");
      }
      break;
    case "table":
      counters.tableChars += validateTableCells(block.rows, path, state);
      break;
    case "data_table":
      validateRequiredText(
        block.caption,
        path,
        "data_table caption",
        DATA_TABLE_CAPTION_MAX_CHARS,
        state,
      );
      counters.dataTableChars += validateTableCells(block.rows, path, state);
      break;
    case "data_visualization":
      counters.charts += 1;
      validateRequiredText(block.title, path, "chart title", CHART_TITLE_MAX_CHARS, state);
      validateChart(block, path, state);
      break;
    case "container":
      if (block.title !== undefined) {
        validateRequiredText(
          block.title.text,
          path,
          "container title",
          CONTAINER_TITLE_MAX_CHARS,
          state,
        );
      }
      if (block.subtitle !== undefined) {
        validateRequiredText(
          block.subtitle.text,
          path,
          "container subtitle",
          CONTAINER_TITLE_MAX_CHARS,
          state,
        );
      }
      if (block.rich_text_title !== undefined) {
        validateBlockId(block.rich_text_title, `${path}.rich_text_title`, state);
        validateRichTextBlock(block.rich_text_title, `${path}.rich_text_title`, state);
      }
      for (const [index, child] of block.child_blocks.entries()) {
        validateBlock(child, `${path}.child_blocks[${String(index)}]`, state, counters);
      }
      break;
    default: {
      const exhaustive: never = block;
      void exhaustive;
    }
  }
}

function validateBlockId(
  block: { readonly block_id?: string | undefined },
  path: string,
  state: ValidationState,
): void {
  if (block.block_id !== undefined && block.block_id.length > BLOCK_ID_MAX_CHARS) {
    addIssue(state, `${path}.block_id`, `block_id > ${String(BLOCK_ID_MAX_CHARS)}`);
  }
}

function validateRequiredText(
  text: string,
  path: string,
  name: string,
  maxChars: number,
  state: ValidationState,
): void {
  if (text.length === 0) {
    addIssue(state, path, `${name} empty`);
  } else if (text.length > maxChars) {
    addIssue(state, path, `${name} > ${String(maxChars)}`);
  }
}

function validateRichTextBlock(block: RichTextBlock, path: string, state: ValidationState): void {
  for (const [index, element] of block.elements.entries()) {
    validateRichTextElement(element, `${path}.elements[${String(index)}]`, state);
  }
}

function validateRichTextElement(
  element: RichTextElement,
  path: string,
  state: ValidationState,
): void {
  switch (element.type) {
    case "rich_text_section":
    case "rich_text_quote":
    case "rich_text_preformatted":
      for (const [index, inline] of element.elements.entries()) {
        validateRichTextInline(inline, `${path}.elements[${String(index)}]`, state);
      }
      break;
    case "rich_text_list":
      for (const [index, section] of element.elements.entries()) {
        validateRichTextElement(section, `${path}.elements[${String(index)}]`, state);
      }
      break;
    default: {
      const exhaustive: never = element;
      void exhaustive;
    }
  }
}

function validateRichTextInline(
  inline: RichTextInline,
  path: string,
  state: ValidationState,
): void {
  switch (inline.type) {
    case "text":
      if (inline.text.length === 0) {
        addIssue(state, path, "rich_text text empty");
      }
      break;
    case "link":
      if (!isValidSlackLinkUrl(inline.url)) {
        addIssue(state, path, "invalid rich text link URL");
      }
      break;
    case "date":
      if (inline.url !== undefined && !isValidSlackLinkUrl(inline.url)) {
        addIssue(state, path, "invalid rich text date URL");
      }
      break;
    case "emoji":
    case "user":
    case "channel":
    case "usergroup":
    case "broadcast":
      break;
    default: {
      const exhaustive: never = inline;
      void exhaustive;
    }
  }
}

function validateTableCells(
  rows: ReadonlyArray<ReadonlyArray<TableCell>>,
  path: string,
  state: ValidationState,
): number {
  let chars = 0;
  for (const [rowIndex, row] of rows.entries()) {
    for (const [cellIndex, cell] of row.entries()) {
      chars += tableCellCharCount(cell);
      const cellPath = `${path}.rows[${String(rowIndex)}][${String(cellIndex)}]`;
      if (cell.type === "rich_text") {
        validateBlockId(cell, cellPath, state);
        validateRichTextBlock(cell, cellPath, state);
      } else if (cell.text.length < TABLE_CELL_MIN_CHARS) {
        addIssue(state, cellPath, "table cell text is empty");
      }
    }
  }
  return chars;
}

function validateChart(
  block: Extract<Block, { type: "data_visualization" }>,
  path: string,
  state: ValidationState,
): void {
  const chart = block.chart;
  if (chart.type === "pie") {
    for (const segment of chart.segments) {
      validateChartLabel(segment.label, path, "pie label", state);
      if (segment.value <= 0) {
        addIssue(state, path, "pie value must be > 0");
      }
    }
    return;
  }
  for (const category of chart.axis_config.categories) {
    validateChartLabel(category, path, "category label", state);
  }
  for (const series of chart.series) {
    validateChartLabel(series.name, path, "series name", state);
    for (const point of series.data) {
      validateChartLabel(point.label, path, "point label", state);
      if (!chart.axis_config.categories.includes(point.label)) {
        addIssue(state, path, `point label ${point.label} missing from categories`);
      }
    }
  }
}

function validateChartLabel(
  label: string,
  path: string,
  name: string,
  state: ValidationState,
): void {
  if (label.length === 0) {
    addIssue(state, path, `${name} empty`);
  } else if (label.length > CHART_LABEL_MAX_CHARS) {
    addIssue(state, path, `${name} > ${String(CHART_LABEL_MAX_CHARS)}`);
  }
}

function requireSectionContent(value: UnknownRecord, path: string, state: ValidationState): void {
  if (value["text"] === undefined && value["fields"] === undefined) {
    addIssue(state, path, "section requires text or fields");
  }
}

function requireExactlyOneImageSource(
  value: UnknownRecord,
  path: string,
  state: ValidationState,
): void {
  const hasFirst = value["image_url"] !== undefined || value["id"] !== undefined;
  const hasSecond = value["slack_file"] !== undefined || value["url"] !== undefined;
  if (hasFirst === hasSecond) {
    addIssue(state, path, "expected exactly one image source");
  }
}

function stringSchema(allowed: ReadonlyArray<string>): StringSchema {
  return { kind: "string", allowed };
}

function numberSchema(integer: boolean, min: number, max: number): NumberSchema {
  return { kind: "number", integer, min, max };
}

function optional(schema: Schema): OptionalSchema {
  return { optional: true, schema };
}

function arraySchema(
  item: Schema,
  min: number,
  max: number,
  emptyMessage: string,
  oversizedMessage: string,
): ArraySchema {
  return { kind: "array", item, min, max, emptyMessage, oversizedMessage };
}

function objectSchema(
  fields: Readonly<Record<string, FieldSchema>>,
  check?: ObjectCheck,
): ObjectSchema {
  return check === undefined ? { kind: "object", fields } : { kind: "object", fields, check };
}

function taggedSchema(type: string, fields: Readonly<Record<string, FieldSchema>>): ObjectSchema {
  return objectSchema({ type: stringSchema([type]), ...fields });
}

function blockSchema(
  type: string,
  fields: Readonly<Record<string, FieldSchema>>,
  check?: ObjectCheck,
): ObjectSchema {
  return objectSchema({ type: stringSchema([type]), ...fields, block_id: optional(STRING) }, check);
}

function unionSchema(
  cases: Readonly<Record<string, ObjectSchema>>,
  unsupportedMessage: string,
  discriminator = "type",
): UnionSchema {
  return { kind: "union", discriminator, cases, unsupportedMessage };
}

function tableRowsSchema(cell: Schema, maxRows: number, name: string): ArraySchema {
  return arraySchema(
    arraySchema(
      cell,
      1,
      TABLE_MAX_COLS,
      "table row empty",
      `${name} cols > ${String(TABLE_MAX_COLS)}`,
    ),
    1,
    maxRows,
    `${name} rows empty`,
    `${name} rows > ${String(maxRows)}`,
  );
}

function isOptional(schema: FieldSchema): schema is OptionalSchema {
  return "optional" in schema;
}

function schemaName(schema: FieldSchema): string {
  if (isOptional(schema)) {
    return schemaName(schema.schema);
  }
  return schema.kind;
}

function addIssue(state: ValidationState, path: string, message: string): void {
  if (state.issues.length >= VALIDATION_ISSUE_MAX) {
    return;
  }
  if (state.issues.length === VALIDATION_ISSUE_MAX - 1) {
    if (!state.issueLimitReported) {
      state.issueLimitReported = true;
      state.issues.push({ path: "$", message: "additional validation issues omitted" });
    }
    return;
  }
  state.issues.push({
    path: clipText(path, VALIDATION_ISSUE_TEXT_MAX_CHARS),
    message: clipText(message, VALIDATION_ISSUE_TEXT_MAX_CHARS),
  });
}

function validationError(issues: ReadonlyArray<ValidationIssue>): Error {
  const prefix = "validateBlocks failed: ";
  const detail = issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
  return new Error(`${prefix}${clipText(detail, VALIDATION_ERROR_MAX_CHARS - prefix.length)}`);
}

function clipText(value: string, maxChars: number): string {
  return value.length <= maxChars ? value : value.slice(0, maxChars);
}
