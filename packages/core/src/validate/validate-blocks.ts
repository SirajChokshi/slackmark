import type { Block, RichTextBlock, RichTextElement, TableCell } from "../blocks/types.js";
import { isValidSlackHttpUrl, isValidSlackLinkUrl } from "../blocks/slack-url.js";
import { tableCellCharCount } from "../blocks/table-cell.js";
import {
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
  HEADER_TEXT_MAX_CHARS,
  IMAGE_ALT_MAX_CHARS,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  SECTION_TEXT_MAX_CHARS,
  TABLE_CELL_CHARS_MAX,
  TABLE_CELL_MIN_CHARS,
  TABLE_MAX_COLS,
  TABLE_MAX_ROWS,
} from "../constants.js";

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

declare const validatedBlocksBrand: unique symbol;

/**
 * Blocks that have passed {@link validateBlocks}.
 */
export type ValidatedBlocks = ReadonlyArray<Block> & {
  readonly [validatedBlocksBrand]: true;
};

interface CumulativeCounters {
  markdownChars: number;
  tableChars: number;
  dataTableChars: number;
  charts: number;
}

/**
 * Assert every documented Block Kit limit from the research doc.
 */
export function validateBlocks(blocks: unknown): ValidatedBlocks {
  const issues: ValidationIssue[] = [];
  try {
    validateBlocksValue(blocks, issues);
  } catch {
    issues.push({ path: "$", message: "block data could not be inspected safely" });
  }

  if (issues.length > 0) {
    const detail = issues.map((x) => `${x.path}: ${x.message}`).join("; ");
    throw new Error(`validateBlocks failed: ${detail}`);
  }

  return blocks as ValidatedBlocks;
}

function validateBlocksValue(value: unknown, issues: ValidationIssue[]): void {
  if (!Array.isArray(value)) {
    issues.push({ path: "$", message: "blocks must be an array" });
    return;
  }
  const blocks = value as ReadonlyArray<unknown>;
  if (blocks.length > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({
      path: "$",
      message: `Too many blocks: ${String(blocks.length)} > ${String(MAX_BLOCKS_PER_MESSAGE)}`,
    });
  }

  const shapeIssueCount = issues.length;
  const visiting = new Set<object>();
  for (const [i, block] of blocks.entries()) {
    validateBlockShape(block, `blocks[${String(i)}]`, issues, visiting, 0);
  }
  if (issues.length > shapeIssueCount) {
    return;
  }

  const counters: CumulativeCounters = {
    markdownChars: 0,
    tableChars: 0,
    dataTableChars: 0,
    charts: 0,
  };
  for (const [i, block] of blocks.entries()) {
    validateBlock(block as Block, `blocks[${String(i)}]`, issues, counters, 0);
  }

  if (counters.markdownChars > MARKDOWN_CUMULATIVE_MAX_CHARS) {
    issues.push({
      path: "$",
      message: `markdown cumulative ${String(counters.markdownChars)} > 12000`,
    });
  }
  if (counters.tableChars > TABLE_CELL_CHARS_MAX) {
    issues.push({
      path: "$",
      message: `table chars ${String(counters.tableChars)} > 10000`,
    });
  }
  if (counters.dataTableChars > DATA_TABLE_CELL_CHARS_MAX) {
    issues.push({
      path: "$",
      message: `data_table chars ${String(counters.dataTableChars)} > 20000`,
    });
  }
  if (counters.charts > DATA_VISUALIZATION_MAX_PER_MESSAGE) {
    issues.push({
      path: "$",
      message: `charts ${String(counters.charts)} > ${String(DATA_VISUALIZATION_MAX_PER_MESSAGE)}`,
    });
  }
}

type UnknownRecord = Readonly<Record<string, unknown>>;

function validateBlockShape(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
  containerChild = false,
): void {
  if (depth > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({ path, message: "block nesting too deep" });
    return;
  }
  const block = recordValue(value, path, issues);
  if (block === undefined || !enterValue(block, path, issues, visiting)) {
    return;
  }
  try {
    const type = requiredString(block, "type", path, issues);
    if (type === undefined) {
      return;
    }
    if (containerChild && !isContainerChildType(type)) {
      issues.push({ path: `${path}.type`, message: `unsupported container child "${type}"` });
    }
    switch (type) {
      case "header":
        validateTextObjectShape(block["text"], `${path}.text`, "plain_text", issues);
        optionalNumber(block, "level", path, issues);
        break;
      case "section":
        validateSectionShape(block, path, issues);
        break;
      case "image":
        validateImageShape(block, path, issues);
        break;
      case "context":
        validateContextShape(block, path, issues);
        break;
      case "markdown":
        requiredString(block, "text", path, issues);
        break;
      case "table":
        validateTableRowsShape(block["rows"], `${path}.rows`, issues, visiting, depth + 1);
        break;
      case "data_table":
        requiredString(block, "caption", path, issues);
        validateTableRowsShape(block["rows"], `${path}.rows`, issues, visiting, depth + 1);
        break;
      case "data_visualization":
        requiredString(block, "title", path, issues);
        validateChartShape(block["chart"], `${path}.chart`, issues);
        break;
      case "container":
        validateContainerShape(block, path, issues, visiting, depth);
        break;
      case "rich_text":
        validateRichTextContentsShape(block, path, issues, visiting, depth);
        break;
      case "divider":
        break;
      default:
        issues.push({ path: `${path}.type`, message: `unsupported block "${type}"` });
    }
  } finally {
    visiting.delete(block);
  }
}

function validateSectionShape(block: UnknownRecord, path: string, issues: ValidationIssue[]): void {
  const text = block["text"];
  const fields = block["fields"];
  if (text === undefined && fields === undefined) {
    issues.push({ path, message: "section requires text or fields" });
    return;
  }
  if (text !== undefined) {
    validateTextObjectShape(text, `${path}.text`, undefined, issues);
  }
  if (fields !== undefined) {
    const values = arrayValue(fields, `${path}.fields`, issues);
    values?.forEach((field, index) => {
      validateTextObjectShape(field, `${path}.fields[${String(index)}]`, undefined, issues);
    });
  }
}

function validateImageShape(block: UnknownRecord, path: string, issues: ValidationIssue[]): void {
  requiredString(block, "alt_text", path, issues);
  if (block["title"] !== undefined) {
    validateTextObjectShape(block["title"], `${path}.title`, "plain_text", issues);
  }
  const imageUrl = block["image_url"];
  const slackFile = block["slack_file"];
  if (imageUrl === undefined && slackFile === undefined) {
    issues.push({ path, message: "image requires image_url or slack_file" });
    return;
  }
  if (imageUrl !== undefined && slackFile !== undefined) {
    issues.push({ path, message: "image must have exactly one source" });
  }
  if (imageUrl !== undefined && typeof imageUrl !== "string") {
    issues.push({ path: `${path}.image_url`, message: "expected string" });
  }
  if (slackFile === undefined) {
    return;
  }
  const file = recordValue(slackFile, `${path}.slack_file`, issues);
  if (file === undefined) {
    return;
  }
  const id = file["id"];
  const url = file["url"];
  if ((id === undefined) === (url === undefined)) {
    issues.push({ path: `${path}.slack_file`, message: "expected exactly one of id or url" });
    return;
  }
  if (id !== undefined && typeof id !== "string") {
    issues.push({ path: `${path}.slack_file.id`, message: "expected string" });
  }
  if (url !== undefined && typeof url !== "string") {
    issues.push({ path: `${path}.slack_file.url`, message: "expected string" });
  }
}

function validateContextShape(block: UnknownRecord, path: string, issues: ValidationIssue[]): void {
  const elements = arrayValue(block["elements"], `${path}.elements`, issues);
  elements?.forEach((value, index) => {
    const elementPath = `${path}.elements[${String(index)}]`;
    const element = recordValue(value, elementPath, issues);
    if (element === undefined) {
      return;
    }
    const type = requiredString(element, "type", elementPath, issues);
    switch (type) {
      case "image":
        requiredString(element, "image_url", elementPath, issues);
        requiredString(element, "alt_text", elementPath, issues);
        break;
      case "mrkdwn":
      case "plain_text":
        requiredString(element, "text", elementPath, issues);
        break;
      case undefined:
        break;
      default:
        issues.push({
          path: `${elementPath}.type`,
          message: `unsupported context element "${type}"`,
        });
    }
  });
}

function validateContainerShape(
  block: UnknownRecord,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
): void {
  if (block["title"] !== undefined) {
    validateTextObjectShape(block["title"], `${path}.title`, "plain_text", issues);
  }
  if (block["subtitle"] !== undefined) {
    validateTextObjectShape(block["subtitle"], `${path}.subtitle`, "plain_text", issues);
  }
  if (block["rich_text_title"] !== undefined) {
    validateRichTextBlockShape(
      block["rich_text_title"],
      `${path}.rich_text_title`,
      issues,
      visiting,
      depth + 1,
    );
  }
  const children = arrayValue(block["child_blocks"], `${path}.child_blocks`, issues);
  children?.forEach((child, index) => {
    validateBlockShape(
      child,
      `${path}.child_blocks[${String(index)}]`,
      issues,
      visiting,
      depth + 1,
      true,
    );
  });
}

function validateTableRowsShape(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
): void {
  const rows = arrayValue(value, path, issues);
  rows?.forEach((rowValue, rowIndex) => {
    const rowPath = `${path}[${String(rowIndex)}]`;
    const row = arrayValue(rowValue, rowPath, issues);
    row?.forEach((cellValue, cellIndex) => {
      const cellPath = `${rowPath}[${String(cellIndex)}]`;
      const cell = recordValue(cellValue, cellPath, issues);
      if (cell === undefined) {
        return;
      }
      const type = requiredString(cell, "type", cellPath, issues);
      switch (type) {
        case "raw_text":
          requiredString(cell, "text", cellPath, issues);
          break;
        case "raw_number":
          requiredString(cell, "text", cellPath, issues);
          requiredNumber(cell, "value", cellPath, issues);
          break;
        case "rich_text":
          validateRichTextBlockShape(cell, cellPath, issues, visiting, depth + 1);
          break;
        case undefined:
          break;
        default:
          issues.push({ path: `${cellPath}.type`, message: `unsupported table cell "${type}"` });
      }
    });
  });
}

function validateRichTextBlockShape(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
): void {
  const block = recordValue(value, path, issues);
  if (block === undefined || !enterValue(block, path, issues, visiting)) {
    return;
  }
  try {
    const type = requiredString(block, "type", path, issues);
    if (type !== undefined && type !== "rich_text") {
      issues.push({ path: `${path}.type`, message: `expected rich_text, got "${type}"` });
      return;
    }
    validateRichTextContentsShape(block, path, issues, visiting, depth);
  } finally {
    visiting.delete(block);
  }
}

function validateRichTextContentsShape(
  block: UnknownRecord,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
): void {
  if (depth > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({ path, message: "rich_text nesting too deep" });
    return;
  }
  const elements = arrayValue(block["elements"], `${path}.elements`, issues);
  elements?.forEach((element, index) => {
    validateRichTextElementShape(
      element,
      `${path}.elements[${String(index)}]`,
      issues,
      visiting,
      depth + 1,
    );
  });
}

function validateRichTextElementShape(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
  depth: number,
): void {
  if (depth > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({ path, message: "rich_text nesting too deep" });
    return;
  }
  const element = recordValue(value, path, issues);
  if (element === undefined || !enterValue(element, path, issues, visiting)) {
    return;
  }
  try {
    const type = requiredString(element, "type", path, issues);
    const values = arrayValue(element["elements"], `${path}.elements`, issues);
    switch (type) {
      case "rich_text_section":
      case "rich_text_quote":
      case "rich_text_preformatted":
        values?.forEach((inline, index) => {
          validateRichTextInlineShape(inline, `${path}.elements[${String(index)}]`, issues);
        });
        break;
      case "rich_text_list":
        values?.forEach((section, index) => {
          const sectionPath = `${path}.elements[${String(index)}]`;
          validateRichTextElementShape(section, sectionPath, issues, visiting, depth + 1);
          const record = recordValue(section, sectionPath, []);
          if (record !== undefined && record["type"] !== "rich_text_section") {
            issues.push({
              path: `${sectionPath}.type`,
              message: "list child must be rich_text_section",
            });
          }
        });
        break;
      case undefined:
        break;
      default:
        issues.push({ path: `${path}.type`, message: `unsupported rich_text element "${type}"` });
    }
  } finally {
    visiting.delete(element);
  }
}

function validateRichTextInlineShape(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): void {
  const inline = recordValue(value, path, issues);
  if (inline === undefined) {
    return;
  }
  const type = requiredString(inline, "type", path, issues);
  switch (type) {
    case "text":
      requiredString(inline, "text", path, issues);
      break;
    case "link":
      requiredString(inline, "url", path, issues);
      optionalString(inline, "text", path, issues);
      break;
    case "emoji":
      requiredString(inline, "name", path, issues);
      optionalString(inline, "unicode", path, issues);
      break;
    case "user":
      requiredString(inline, "user_id", path, issues);
      break;
    case "channel":
      requiredString(inline, "channel_id", path, issues);
      break;
    case "usergroup":
      requiredString(inline, "usergroup_id", path, issues);
      break;
    case "broadcast": {
      const range = requiredString(inline, "range", path, issues);
      if (range !== undefined && range !== "here" && range !== "channel" && range !== "everyone") {
        issues.push({ path: `${path}.range`, message: `unsupported broadcast range "${range}"` });
      }
      break;
    }
    case "date":
      requiredNumber(inline, "timestamp", path, issues);
      requiredString(inline, "format", path, issues);
      optionalString(inline, "url", path, issues);
      optionalString(inline, "fallback", path, issues);
      break;
    case undefined:
      break;
    default:
      issues.push({ path: `${path}.type`, message: `unsupported rich_text inline "${type}"` });
  }
}

function validateTextObjectShape(
  value: unknown,
  path: string,
  expectedType: "plain_text" | undefined,
  issues: ValidationIssue[],
): void {
  const text = recordValue(value, path, issues);
  if (text === undefined) {
    return;
  }
  const type = requiredString(text, "type", path, issues);
  if (
    type !== undefined &&
    type !== (expectedType ?? "plain_text") &&
    (expectedType !== undefined || type !== "mrkdwn")
  ) {
    issues.push({ path: `${path}.type`, message: `unsupported text type "${type}"` });
  }
  requiredString(text, "text", path, issues);
}

function validateChartShape(value: unknown, path: string, issues: ValidationIssue[]): void {
  const chart = recordValue(value, path, issues);
  if (chart === undefined) {
    return;
  }
  const type = requiredString(chart, "type", path, issues);
  if (type === "pie") {
    const segments = arrayValue(chart["segments"], `${path}.segments`, issues);
    segments?.forEach((value, index) => {
      const segmentPath = `${path}.segments[${String(index)}]`;
      const segment = recordValue(value, segmentPath, issues);
      if (segment !== undefined) {
        requiredString(segment, "label", segmentPath, issues);
        requiredNumber(segment, "value", segmentPath, issues);
      }
    });
    return;
  }
  if (type !== "bar" && type !== "area" && type !== "line") {
    if (type !== undefined) {
      issues.push({ path: `${path}.type`, message: `unsupported chart "${type}"` });
    }
    return;
  }
  const axis = recordValue(chart["axis_config"], `${path}.axis_config`, issues);
  const categories =
    axis === undefined
      ? undefined
      : arrayValue(axis["categories"], `${path}.axis_config.categories`, issues);
  categories?.forEach((category, index) => {
    if (typeof category !== "string") {
      issues.push({
        path: `${path}.axis_config.categories[${String(index)}]`,
        message: "expected string",
      });
    }
  });
  const series = arrayValue(chart["series"], `${path}.series`, issues);
  series?.forEach((value, seriesIndex) => {
    const seriesPath = `${path}.series[${String(seriesIndex)}]`;
    const item = recordValue(value, seriesPath, issues);
    if (item === undefined) {
      return;
    }
    requiredString(item, "name", seriesPath, issues);
    const data = arrayValue(item["data"], `${seriesPath}.data`, issues);
    data?.forEach((pointValue, pointIndex) => {
      const pointPath = `${seriesPath}.data[${String(pointIndex)}]`;
      const point = recordValue(pointValue, pointPath, issues);
      if (point !== undefined) {
        requiredString(point, "label", pointPath, issues);
        requiredNumber(point, "value", pointPath, issues);
      }
    });
  });
}

function isContainerChildType(type: string): boolean {
  return (
    type === "rich_text" ||
    type === "header" ||
    type === "divider" ||
    type === "section" ||
    type === "image" ||
    type === "context" ||
    type === "table"
  );
}

function enterValue(
  value: object,
  path: string,
  issues: ValidationIssue[],
  visiting: Set<object>,
): boolean {
  if (visiting.has(value)) {
    issues.push({ path, message: "cyclic block data" });
    return false;
  }
  visiting.add(value);
  return true;
}

function recordValue(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): UnknownRecord | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    issues.push({ path, message: "expected object" });
    return undefined;
  }
  return value as UnknownRecord;
}

function arrayValue(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
): ReadonlyArray<unknown> | undefined {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "expected array" });
    return undefined;
  }
  return value as ReadonlyArray<unknown>;
}

function requiredString(
  value: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): string | undefined {
  const field = value[key];
  if (typeof field !== "string") {
    issues.push({ path: `${path}.${key}`, message: "expected string" });
    return undefined;
  }
  return field;
}

function optionalString(
  value: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): string | undefined {
  const field = value[key];
  if (field === undefined) {
    return undefined;
  }
  if (typeof field !== "string") {
    issues.push({ path: `${path}.${key}`, message: "expected string" });
    return undefined;
  }
  return field;
}

function requiredNumber(
  value: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): number | undefined {
  const field = value[key];
  if (typeof field !== "number" || !Number.isFinite(field)) {
    issues.push({ path: `${path}.${key}`, message: "expected finite number" });
    return undefined;
  }
  return field;
}

function optionalNumber(
  value: UnknownRecord,
  key: string,
  path: string,
  issues: ValidationIssue[],
): number | undefined {
  if (value[key] === undefined) {
    return undefined;
  }
  return requiredNumber(value, key, path, issues);
}

function validateBlock(
  block: Block,
  path: string,
  issues: ValidationIssue[],
  counters: CumulativeCounters,
  depth: number,
): void {
  // Containers can nest in hand-crafted payloads; bound recursion so cycles cannot
  // stack-overflow. Message-depth beyond the block budget is already illegal.
  if (depth > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({ path, message: "container nesting too deep" });
    return;
  }

  switch (block.type) {
    case "header":
      if (block.text.text.length === 0) {
        issues.push({ path, message: "header text empty" });
      } else if (block.text.text.length > HEADER_TEXT_MAX_CHARS) {
        issues.push({ path, message: "header text > 150" });
      }
      if (block.level !== undefined && (block.level < 1 || block.level > 4)) {
        issues.push({ path, message: "header level out of 1–4" });
      }
      break;
    case "section":
      if (block.text !== undefined) {
        if (block.text.text.length === 0) {
          issues.push({ path, message: "section text empty" });
        } else if (block.text.text.length > SECTION_TEXT_MAX_CHARS) {
          issues.push({ path, message: "section text > 3000" });
        }
      }
      break;
    case "image":
      if (block.alt_text.length === 0) {
        issues.push({ path, message: "image alt empty" });
      } else if (block.alt_text.length > IMAGE_ALT_MAX_CHARS) {
        issues.push({ path, message: "image alt > 2000" });
      }
      if (block.title !== undefined) {
        if (block.title.text.length === 0) {
          issues.push({ path, message: "image title empty" });
        } else if (block.title.text.length > IMAGE_ALT_MAX_CHARS) {
          issues.push({ path, message: "image title > 2000" });
        }
      }
      if (block.image_url !== undefined && !isValidSlackHttpUrl(block.image_url)) {
        issues.push({ path, message: "image_url invalid" });
      }
      if ("slack_file" in block) {
        if ("id" in block.slack_file && block.slack_file.id.trim().length === 0) {
          issues.push({ path, message: "slack_file.id empty" });
        }
        if ("url" in block.slack_file && !isValidSlackHttpUrl(block.slack_file.url)) {
          issues.push({ path, message: "slack_file.url invalid" });
        }
      }
      break;
    case "context":
      // Slack context blocks require 1–CONTEXT_ELEMENTS_MAX elements
      // (https://docs.slack.dev/reference/block-kit/blocks/context-block).
      if (block.elements.length === 0) {
        issues.push({ path, message: "context elements empty" });
      } else if (block.elements.length > CONTEXT_ELEMENTS_MAX) {
        issues.push({ path, message: "context elements > 10" });
      }
      for (const element of block.elements) {
        if (element.type === "image") {
          if (element.alt_text.length === 0) {
            issues.push({ path, message: "context image alt empty" });
          }
          if (!isValidSlackHttpUrl(element.image_url)) {
            issues.push({ path, message: "context image_url invalid" });
          }
        } else if (element.text.length === 0) {
          issues.push({ path, message: "context text empty" });
        }
      }
      break;
    case "markdown":
      counters.markdownChars += block.text.length;
      if (block.text.length === 0) {
        issues.push({ path, message: "markdown text empty" });
      }
      break;
    case "table":
      if (block.rows.length > TABLE_MAX_ROWS) {
        issues.push({ path, message: "table rows > 100" });
      }
      counters.tableChars += validateTableCells(block.rows, path, "table cols > 20", issues);
      break;
    case "data_table":
      if (block.rows.length > DATA_TABLE_MAX_DATA_ROWS + 1) {
        issues.push({ path, message: "data_table rows > 201" });
      }
      if (block.caption.length === 0) {
        issues.push({ path, message: "data_table caption empty" });
      } else if (block.caption.length > DATA_TABLE_CAPTION_MAX_CHARS) {
        issues.push({ path, message: "data_table caption > 150" });
      }
      counters.dataTableChars += validateTableCells(
        block.rows,
        path,
        "data_table cols > 20",
        issues,
      );
      break;
    case "data_visualization":
      counters.charts += 1;
      if (block.title.length === 0) {
        issues.push({ path, message: "chart title empty" });
      } else if (block.title.length > CHART_TITLE_MAX_CHARS) {
        issues.push({ path, message: "chart title > 50" });
      }
      validateChart(block, path, issues);
      break;
    case "container":
      if (block.child_blocks.length > CONTAINER_CHILDREN_MAX) {
        issues.push({ path, message: "container children > 10" });
      }
      if (block.title !== undefined) {
        if (block.title.text.length === 0) {
          issues.push({ path, message: "container title empty" });
        } else if (block.title.text.length > CONTAINER_TITLE_MAX_CHARS) {
          issues.push({ path, message: "container title > 150" });
        }
      }
      if (block.rich_text_title !== undefined) {
        validateRichTextBlock(block.rich_text_title, `${path}.rich_text_title`, issues);
      }
      // Typed ContainerChildBlock excludes charts/nested containers; hand-crafted
      // payloads can still smuggle them — recurse so counters and per-block checks apply.
      for (const [i, child] of block.child_blocks.entries()) {
        validateBlock(child, `${path}.child_blocks[${String(i)}]`, issues, counters, depth + 1);
      }
      break;
    case "divider":
      break;
    case "rich_text":
      validateRichTextBlock(block, path, issues);
      break;
    default: {
      const exhaustive: never = block;
      void exhaustive;
      break;
    }
  }
}

function validateRichTextBlock(
  block: RichTextBlock,
  path: string,
  issues: ValidationIssue[],
): void {
  if (block.elements.length === 0) {
    issues.push({ path, message: "rich_text elements empty" });
    return;
  }
  for (const [i, element] of block.elements.entries()) {
    validateRichTextElement(element, `${path}.elements[${String(i)}]`, issues);
  }
}

function validateRichTextElement(
  element: RichTextElement,
  path: string,
  issues: ValidationIssue[],
): void {
  switch (element.type) {
    case "rich_text_section":
    case "rich_text_quote":
    case "rich_text_preformatted":
      if (element.elements.length === 0) {
        issues.push({ path, message: `${element.type} elements empty` });
        return;
      }
      for (const [i, inline] of element.elements.entries()) {
        if (inline.type === "link" && !isValidSlackLinkUrl(inline.url)) {
          issues.push({
            path: `${path}.elements[${String(i)}]`,
            message: "invalid rich text link URL",
          });
        }
        if (
          inline.type === "date" &&
          inline.url !== undefined &&
          !isValidSlackLinkUrl(inline.url)
        ) {
          issues.push({
            path: `${path}.elements[${String(i)}]`,
            message: "invalid rich text date URL",
          });
        }
      }
      break;
    case "rich_text_list":
      if (element.elements.length === 0) {
        issues.push({ path, message: "rich_text_list elements empty" });
        return;
      }
      for (const [i, section] of element.elements.entries()) {
        validateRichTextElement(section, `${path}.elements[${String(i)}]`, issues);
      }
      break;
    default: {
      const exhaustive: never = element;
      void exhaustive;
      break;
    }
  }
}

/** Count cell chars and validate any rich_text cells (links / empty elements). */
function validateTableCells(
  rows: ReadonlyArray<ReadonlyArray<TableCell>>,
  path: string,
  colsMessage: string,
  issues: ValidationIssue[],
): number {
  let chars = 0;
  for (const [r, row] of rows.entries()) {
    if (row.length > TABLE_MAX_COLS) {
      issues.push({ path, message: colsMessage });
    }
    for (const [c, cell] of row.entries()) {
      chars += tableCellCharCount(cell);
      const cellPath = `${path}.rows[${String(r)}][${String(c)}]`;
      if (cell.type === "rich_text") {
        validateRichTextBlock(cell, cellPath, issues);
      } else if (cell.text.length < TABLE_CELL_MIN_CHARS) {
        issues.push({ path: cellPath, message: "table cell text is empty" });
      }
    }
  }
  return chars;
}

function validateChart(
  block: Extract<Block, { type: "data_visualization" }>,
  path: string,
  issues: ValidationIssue[],
): void {
  const chart = block.chart;
  if (chart.type === "pie") {
    if (chart.segments.length < 1 || chart.segments.length > CHART_SEGMENTS_MAX) {
      issues.push({ path, message: "pie segments out of 1–12" });
    }
    for (const s of chart.segments) {
      if (s.label.length === 0) {
        issues.push({ path, message: "pie label empty" });
      } else if (s.label.length > CHART_LABEL_MAX_CHARS) {
        issues.push({ path, message: "pie label > 20" });
      }
      if (!(s.value > 0)) {
        issues.push({ path, message: "pie value must be > 0" });
      }
    }
    return;
  }
  if (chart.series.length < 1 || chart.series.length > CHART_SERIES_MAX) {
    issues.push({ path, message: "series out of 1–12" });
  }
  if (chart.axis_config.categories.length > CHART_POINTS_MAX) {
    issues.push({ path, message: "categories > 20" });
  }
  for (const category of chart.axis_config.categories) {
    if (category.length === 0) {
      issues.push({ path, message: "category label empty" });
    } else if (category.length > CHART_LABEL_MAX_CHARS) {
      issues.push({ path, message: "category label > 20" });
    }
  }
  for (const s of chart.series) {
    if (s.name.length === 0) {
      issues.push({ path, message: "series name empty" });
    } else if (s.name.length > CHART_LABEL_MAX_CHARS) {
      issues.push({ path, message: "series name > 20" });
    }
    if (s.data.length < 1 || s.data.length > CHART_POINTS_MAX) {
      issues.push({ path, message: "points out of 1–20" });
    }
    for (const p of s.data) {
      if (p.label.length === 0) {
        issues.push({ path, message: "point label empty" });
      } else if (p.label.length > CHART_LABEL_MAX_CHARS) {
        issues.push({ path, message: "point label > 20" });
      }
      if (!chart.axis_config.categories.includes(p.label)) {
        issues.push({ path, message: `point label ${p.label} missing from categories` });
      }
    }
  }
}
