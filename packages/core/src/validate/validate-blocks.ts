import type { Block, TableCell } from "../blocks/types.js";
import {
  CHART_LABEL_MAX_CHARS,
  CHART_POINTS_MAX,
  CHART_SEGMENTS_MAX,
  CHART_SERIES_MAX,
  CHART_TITLE_MAX_CHARS,
  CONTAINER_CHILDREN_MAX,
  CONTAINER_TITLE_MAX_CHARS,
  CONTEXT_ELEMENTS_MAX,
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

  let markdownChars = 0;
  let tableChars = 0;
  let dataTableChars = 0;
  let charts = 0;

  blocks.forEach((block, i) => {
    const path = `blocks[${String(i)}]`;
    switch (block.type) {
      case "header":
        if (block.text.text.length > HEADER_TEXT_MAX_CHARS) {
          issues.push({ path, message: "header text > 150" });
        }
        if (block.level !== undefined && (block.level < 1 || block.level > 4)) {
          issues.push({ path, message: "header level out of 1–4" });
        }
        break;
      case "section":
        if (block.text !== undefined && block.text.text.length > SECTION_TEXT_MAX_CHARS) {
          issues.push({ path, message: "section text > 3000" });
        }
        break;
      case "image":
        if (block.alt_text.length > IMAGE_ALT_MAX_CHARS) {
          issues.push({ path, message: "image alt > 2000" });
        }
        if (block.image_url !== undefined && block.image_url.length > IMAGE_URL_MAX_CHARS) {
          issues.push({ path, message: "image_url > 3000" });
        }
        break;
      case "context":
        if (block.elements.length > CONTEXT_ELEMENTS_MAX) {
          issues.push({ path, message: "context elements > 10" });
        }
        break;
      case "markdown":
        markdownChars += block.text.length;
        break;
      case "table": {
        if (block.rows.length > TABLE_MAX_ROWS) {
          issues.push({ path, message: "table rows > 100" });
        }
        for (const row of block.rows) {
          if (row.length > TABLE_MAX_COLS) {
            issues.push({ path, message: "table cols > 20" });
          }
          for (const cell of row) {
            tableChars += cellCharCount(cell);
          }
        }
        break;
      }
      case "data_table": {
        if (block.rows.length > DATA_TABLE_MAX_DATA_ROWS + 1) {
          issues.push({ path, message: "data_table rows > 201" });
        }
        for (const row of block.rows) {
          if (row.length > TABLE_MAX_COLS) {
            issues.push({ path, message: "data_table cols > 20" });
          }
          for (const cell of row) {
            dataTableChars += cellCharCount(cell);
          }
        }
        break;
      }
      case "data_visualization":
        charts += 1;
        if (block.title.length > CHART_TITLE_MAX_CHARS) {
          issues.push({ path, message: "chart title > 50" });
        }
        validateChart(block, path, issues);
        break;
      case "container":
        if (block.child_blocks.length > CONTAINER_CHILDREN_MAX) {
          issues.push({ path, message: "container children > 10" });
        }
        if (block.title !== undefined && block.title.text.length > CONTAINER_TITLE_MAX_CHARS) {
          issues.push({ path, message: "container title > 150" });
        }
        break;
      case "divider":
      case "rich_text":
        break;
      default: {
        const exhaustive: never = block;
        void exhaustive;
        break;
      }
    }
  });

  if (markdownChars > MARKDOWN_CUMULATIVE_MAX_CHARS) {
    issues.push({
      path: "$",
      message: `markdown cumulative ${String(markdownChars)} > 12000`,
    });
  }
  if (tableChars > TABLE_CELL_CHARS_MAX) {
    issues.push({
      path: "$",
      message: `table chars ${String(tableChars)} > 10000`,
    });
  }
  if (dataTableChars > DATA_TABLE_CELL_CHARS_MAX) {
    issues.push({
      path: "$",
      message: `data_table chars ${String(dataTableChars)} > 20000`,
    });
  }
  if (charts > DATA_VISUALIZATION_MAX_PER_MESSAGE) {
    issues.push({
      path: "$",
      message: `charts ${String(charts)} > ${String(DATA_VISUALIZATION_MAX_PER_MESSAGE)}`,
    });
  }

  if (issues.length > 0) {
    const detail = issues.map((x) => `${x.path}: ${x.message}`).join("; ");
    throw new Error(`validateBlocks failed: ${detail}`);
  }

  return blocks as ValidatedBlocks;
}

function cellCharCount(cell: TableCell): number {
  if (cell.type === "raw_text") {
    return cell.text.length;
  }
  if (cell.type === "raw_number") {
    return cell.text.length;
  }
  return JSON.stringify(cell).length;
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
      if (s.label.length > CHART_LABEL_MAX_CHARS) {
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
  for (const s of chart.series) {
    if (s.name.length > CHART_LABEL_MAX_CHARS) {
      issues.push({ path, message: "series name > 20" });
    }
    if (s.data.length < 1 || s.data.length > CHART_POINTS_MAX) {
      issues.push({ path, message: "points out of 1–20" });
    }
    for (const p of s.data) {
      if (p.label.length > CHART_LABEL_MAX_CHARS) {
        issues.push({ path, message: "point label > 20" });
      }
      if (!chart.axis_config.categories.includes(p.label)) {
        issues.push({ path, message: `point label ${p.label} missing from categories` });
      }
    }
  }
}
