import type { Block, RichTextBlock, RichTextElement, TableCell } from "../blocks/types.js";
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
  IMAGE_URL_MAX_CHARS,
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
export function validateBlocks(blocks: ReadonlyArray<Block>): ValidatedBlocks {
  const issues: ValidationIssue[] = [];
  if (blocks.length > MAX_BLOCKS_PER_MESSAGE) {
    issues.push({
      path: "$",
      message: `Too many blocks: ${String(blocks.length)} > ${String(MAX_BLOCKS_PER_MESSAGE)}`,
    });
  }

  const counters: CumulativeCounters = {
    markdownChars: 0,
    tableChars: 0,
    dataTableChars: 0,
    charts: 0,
  };

  blocks.forEach((block, i) => {
    validateBlock(block, `blocks[${String(i)}]`, issues, counters, 0);
  });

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

  if (issues.length > 0) {
    const detail = issues.map((x) => `${x.path}: ${x.message}`).join("; ");
    throw new Error(`validateBlocks failed: ${detail}`);
  }

  return blocks as ValidatedBlocks;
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
      if (
        block.image_url !== undefined &&
        !isAbsoluteHttpUrl(block.image_url, IMAGE_URL_MAX_CHARS)
      ) {
        issues.push({ path, message: "image_url invalid" });
      }
      if ("slack_file" in block) {
        if ("id" in block.slack_file && block.slack_file.id.trim().length === 0) {
          issues.push({ path, message: "slack_file.id empty" });
        }
        if (
          "url" in block.slack_file &&
          !isAbsoluteHttpUrl(block.slack_file.url, IMAGE_URL_MAX_CHARS)
        ) {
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

function isAbsoluteHttpUrl(value: string, maxChars: number): boolean {
  if (value.length === 0 || value.length > maxChars || !hasValidSlackUrlCharacters(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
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
        if (inline.type === "link" && !isValidRichTextLinkUrl(inline.url)) {
          issues.push({
            path: `${path}.elements[${String(i)}]`,
            message: "invalid rich text link URL",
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

/**
 * Slack rich text `link` elements require absolute http(s)/mailto URLs; relative
 * URLs (`/path`, `#fragment`) or other schemes are rejected with invalid_blocks.
 * https://docs.slack.dev/reference/block-kit/block-elements/rich-text-elements
 *
 * Honest local duplicate of `isValidLinkUrl` in adapters/slack-labeled-link.ts — validate must
 * not import adapters (layering: adapters → … → validate).
 */
const HTTP_OR_MAILTO_URL_RE = /^(https?:|mailto:)/i;
const WHITESPACE_CHARACTER_RE = /\s/u;

function isValidRichTextLinkUrl(url: string): boolean {
  if (url.length === 0 || url.length > IMAGE_URL_MAX_CHARS || !HTTP_OR_MAILTO_URL_RE.test(url)) {
    return false;
  }
  return hasValidSlackUrlCharacters(url);
}

function hasValidSlackUrlCharacters(url: string): boolean {
  for (const character of url) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      character === "|" ||
      character === "<" ||
      character === ">" ||
      WHITESPACE_CHARACTER_RE.test(character) ||
      codePoint <= 31 ||
      codePoint === 127
    ) {
      return false;
    }
  }
  return true;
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
