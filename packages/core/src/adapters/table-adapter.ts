import type { AlignType, RootContent, Table, TableCell as MdastTableCell } from "mdast";
import { toString } from "mdast-util-to-string";

import type {
  Block,
  DataTableBlock,
  MarkdownBlock,
  RichTextBlock,
  TableBlock,
  TableCell,
  TableColumnSetting,
} from "../blocks/types.js";
import { tableCellCharCount } from "../blocks/table-cell.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RecordingDegradationCollector } from "../budget/recording-degradation-collector.js";
import {
  DATA_TABLE_CAPTION_MAX_CHARS,
  DATA_TABLE_MAX_DATA_ROWS,
  TABLE_CELL_MIN_CHARS,
  TABLE_CELL_WRAP_THRESHOLD,
  TABLE_MAX_COLS,
  TABLE_PREFERRED_MAX_ROWS,
} from "../constants.js";
import { sliceRequiredGraphemeSafe } from "../utf16.js";

import { collectFlattenedUrls, type FlattenedUrl } from "./block-to-plain-text.js";
import { emitPhrasing, preformattedRichText } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { phrasingToMarkdown } from "./phrasing-to-markdown.js";

/**
 * GFM tables → table / data_table / markdown / ASCII fallbacks.
 */
export class TableAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "table";
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const table = normalizeTableRows(node as Table, ctx);
    const markdown = toPipeMarkdown(table, ctx);
    const rowCount = table.children.length;
    const colCount = table.children[0]?.children.length ?? 0;

    if (colCount > TABLE_MAX_COLS) {
      const cellChars = countEmittedCellChars(table, ctx, "table");
      return markdownThenAscii(table, markdown, cellChars, "Table exceeds 20 columns");
    }

    if (rowCount <= TABLE_PREFERRED_MAX_ROWS) {
      // Match validateBlocks measurement (JSON size for rich_text cells).
      const cellChars = countEmittedCellChars(table, ctx, "table");
      return [
        {
          requires: ["tableBlock"],
          budget: { blocks: 1, tableChars: cellChars },
          emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
            return [buildTableBlock(table, ctx)];
          },
        },
        ...markdownThenAscii(table, markdown, cellChars, "tableBlock unavailable or char budget"),
      ];
    }

    // >50 rows → data_table (≤200 data rows)
    const dataRows = Math.max(0, rowCount - 1);
    if (dataRows <= DATA_TABLE_MAX_DATA_ROWS) {
      const preferredTable = truncateRows(table, TABLE_PREFERRED_MAX_ROWS);
      const preferredChars = countEmittedCellChars(preferredTable, ctx, "table");
      // data_table headers stay raw_text — count with that mode so budget matches emit.
      const dataTableChars = countEmittedCellChars(table, ctx, "data_table");
      return [
        {
          requires: ["dataTable"],
          budget: { blocks: 1, dataTableChars },
          emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
            emitCtx.degradations.add({
              nodeType: "table",
              from: "table",
              to: "data_table",
              reason: `Table has ${String(rowCount)} rows (>${String(TABLE_PREFERRED_MAX_ROWS)}); using data_table`,
              path: emitCtx.path,
            });
            return [buildDataTable(table, emitCtx)];
          },
        },
        {
          requires: ["tableBlock"],
          budget: { blocks: 1, tableChars: preferredChars },
          emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
            emitCtx.degradations.add({
              nodeType: "table",
              from: "data_table",
              to: "table",
              reason: "dataTable unavailable; truncating to table block capacity",
              path: emitCtx.path,
            });
            return [buildTableBlock(preferredTable, emitCtx)];
          },
        },
        ...markdownThenAscii(table, markdown, dataTableChars, "native table unavailable"),
      ];
    }

    // >200 data rows → split warning + first chunk as data_table / table
    const dataChunk = truncateRows(table, DATA_TABLE_MAX_DATA_ROWS + 1);
    const dataChunkChars = countEmittedCellChars(dataChunk, ctx, "data_table");
    return [
      {
        requires: ["dataTable"],
        budget: { blocks: 1, dataTableChars: dataChunkChars },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "table",
            from: "table",
            to: "data_table.split",
            reason: `Table has ${String(dataRows)} data rows; emitting first ${String(DATA_TABLE_MAX_DATA_ROWS)}`,
            path: emitCtx.path,
          });
          return [buildDataTable(dataChunk, emitCtx)];
        },
      },
      ...markdownThenAscii(table, markdown, dataChunkChars, "oversized table"),
    ];
  }
}

/**
 * GFM tables key column count off the header row: shorter rows get empty
 * cells inserted and excess cells are ignored
 * (https://github.github.com/gfm/#tables-extension-). remark preserves rows
 * as authored, so without this step ragged rows reach the Slack table block
 * misaligned against `column_settings`.
 */
function normalizeTableRows(table: Table, ctx: ConversionContext): Table {
  const colCount = table.children[0]?.children.length ?? 0;
  if (colCount === 0 || table.children.every((row) => row.children.length === colCount)) {
    return table;
  }
  const children = table.children.map((row, rowIndex) => {
    if (row.children.length === colCount) {
      return row;
    }
    if (row.children.length > colCount) {
      ctx.degradations.add({
        nodeType: "table",
        from: `row[${String(rowIndex)}]: ${String(row.children.length)} cells`,
        to: `${String(colCount)} cells`,
        reason: "Cells beyond the header column count dropped (GFM ignores the excess)",
        path: ctx.path,
      });
      return { ...row, children: row.children.slice(0, colCount) };
    }
    const padding = Array.from(
      { length: colCount - row.children.length },
      (): MdastTableCell => ({ type: "tableCell", children: [] }),
    );
    return { ...row, children: [...row.children, ...padding] };
  });
  return { ...table, children };
}

function markdownThenAscii(
  table: Table,
  markdown: string,
  cellChars: number,
  reason: string,
): Candidate[] {
  return [
    {
      requires: ["markdownBlock"],
      budget: { blocks: 1, markdownChars: markdown.length },
      emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
        ctx.degradations.add({
          nodeType: "table",
          from: "native_table",
          to: "markdown",
          reason,
          path: ctx.path,
        });
        flagMarkdownImageSubstitutions(table, ctx);
        const block: MarkdownBlock = { type: "markdown", text: markdown };
        ctx.markdownSourceNodes.set(block, table);
        return [block];
      },
    },
    {
      budget: { blocks: 1 },
      emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
        ctx.degradations.add({
          nodeType: "table",
          from: "markdown",
          to: "ascii_preformatted",
          reason: `${reason}; markdown unavailable (chars≈${String(cellChars)})`,
          path: ctx.path,
        });
        return [asciiTableBlock(markdown)];
      },
    },
  ];
}

function buildTableBlock(table: Table, ctx: ConversionContext): TableBlock {
  return {
    type: "table",
    rows: buildRows(table, ctx, "table"),
    column_settings: columnSettings(table),
  };
}

/**
 * Emit every cell and flag the blanks that had to be padded to satisfy Slack's
 * `minLength: 1` on `raw_text`/`raw_number` text.
 */
function buildRows(
  table: Table,
  ctx: ConversionContext,
  mode: "table" | "data_table",
): ReadonlyArray<ReadonlyArray<TableCell>> {
  let padded = 0;
  const rows = table.children.map((row, rowIndex) =>
    row.children.map((cell) => {
      if (mode === "data_table" && rowIndex === 0) {
        flagDataTableHeaderUrlLosses(cell, ctx);
      }
      const emitted =
        mode === "data_table"
          ? cellForDataTable(cell, ctx, rowIndex)
          : cellToSlack(cell, ctx, rowIndex === 0);
      if (emitted.type === "raw_text" && emitted.text === EMPTY_CELL_TEXT) {
        padded += 1;
      }
      return emitted;
    }),
  );
  if (padded > 0) {
    ctx.degradations.add({
      nodeType: "table",
      from: `${String(padded)} empty cells`,
      to: "single-space cells",
      reason: "Slack rejects empty table cell text; padded to one space",
      path: ctx.path,
    });
  }
  return rows;
}

function buildDataTable(table: Table, ctx: ConversionContext): DataTableBlock {
  const captionRaw =
    ctx.precedingHeading !== undefined && ctx.precedingHeading.length > 0
      ? ctx.precedingHeading
      : "Table";
  const caption = sliceRequiredGraphemeSafe(captionRaw, DATA_TABLE_CAPTION_MAX_CHARS);
  if (captionRaw.length > DATA_TABLE_CAPTION_MAX_CHARS) {
    ctx.degradations.add({
      nodeType: "table",
      from: "data_table.caption",
      to: "truncated",
      reason: "data_table caption truncated to 150 chars",
      path: ctx.path,
    });
  }
  return {
    type: "data_table",
    caption,
    rows: buildRows(table, ctx, "data_table"),
    page_size: 5,
    row_header_column_index: 0,
  };
}

/**
 * Slack requires at least one character in every `raw_text`/`raw_number` cell
 * (`minLength: 1`), so a blank markdown cell renders as a single space.
 * https://docs.slack.dev/reference/block-kit/blocks/data-table-block
 */
const EMPTY_CELL_TEXT = " ";

function cellText(text: string): string {
  return text.length >= TABLE_CELL_MIN_CHARS ? text : EMPTY_CELL_TEXT;
}

/** Slack forbids rich_text in data_table headers; keep emission and budget counting aligned. */
function cellForDataTable(
  cell: MdastTableCell,
  ctx: ConversionContext,
  rowIndex: number,
): TableCell {
  if (rowIndex === 0) {
    return { type: "raw_text", text: cellText(toString(cell)) };
  }
  return cellToSlack(cell, ctx, false);
}

function cellToSlack(cell: MdastTableCell, ctx: ConversionContext, header: boolean): TableCell {
  // Emit the cell through the shared inline pipeline so Slack entity tokens
  // (<@U…>, <!here>), emoji shortcodes, mention resolvers, and labeled links
  // are converted instead of landing in raw_text as literal source text. A
  // cell that reduces to one unstyled text element stays raw_text/raw_number.
  const inline = emitPhrasing(cell.children, ctx);
  const single = inline.elements.length === 1 ? inline.elements[0] : undefined;
  const isEmpty = inline.elements.length === 0;
  const isSingleUnstyledText = single?.type === "text" && single.style === undefined;
  const plainText = isEmpty ? toString(cell) : isSingleUnstyledText ? single.text : undefined;
  if (plainText !== undefined) {
    // Header row titles must stay text — numeric-looking labels like "2024" are not values.
    const trimmed = plainText.trim();
    if (!header && /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return { type: "raw_number", value: Number(trimmed), text: trimmed };
    }
    return { type: "raw_text", text: cellText(plainText) };
  }
  const rich: RichTextBlock = {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: inline.elements,
      },
    ],
  };
  return rich;
}

function columnSettings(table: Table): ReadonlyArray<TableColumnSetting | null> {
  const align = table.align ?? [];
  const colCount = table.children[0]?.children.length ?? 0;
  const settings: Array<TableColumnSetting | null> = [];
  for (let i = 0; i < colCount; i += 1) {
    const a = align[i] as AlignType | null | undefined;
    const long = table.children.some(
      (row) =>
        toString(row.children[i] ?? { type: "text", value: "" }).length > TABLE_CELL_WRAP_THRESHOLD,
    );
    const alignVal = a === "left" || a === "center" || a === "right" ? a : undefined;
    if (alignVal === undefined && !long) {
      settings.push(null);
    } else {
      settings.push({
        align: alignVal,
        is_wrapped: long ? true : undefined,
      });
    }
  }
  return settings;
}

function countEmittedCellChars(
  table: Table,
  ctx: ConversionContext,
  mode: "table" | "data_table",
): number {
  const probe = ctx.withDegradations(new RecordingDegradationCollector());
  let n = 0;
  for (const [rowIndex, row] of table.children.entries()) {
    for (const cell of row.children) {
      const emitted =
        mode === "data_table"
          ? cellForDataTable(cell, probe, rowIndex)
          : cellToSlack(cell, probe, rowIndex === 0);
      n += tableCellCharCount(emitted);
    }
  }
  return n;
}

function truncateRows(table: Table, maxRows: number): Table {
  return {
    ...table,
    children: table.children.slice(0, maxRows),
  };
}

function toPipeMarkdown(table: Table, ctx: ConversionContext): string {
  const rows = table.children.map((row) =>
    row.children.map((cell) =>
      phrasingToMarkdown(cell.children, ctx.definitions, ctx.footnoteNumbers).replace(/\|/g, "\\|"),
    ),
  );
  if (rows.length === 0) {
    return "";
  }
  const header = rows[0] ?? [];
  const align = table.align ?? [];
  const sep = header.map((_, i) => {
    const a = align[i];
    if (a === "center") return ":---:";
    if (a === "right") return "---:";
    if (a === "left") return ":---";
    return "---";
  });
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...rows.slice(1).map((r) => `| ${r.join(" | ")} |`),
  ];
  return lines.join("\n");
}

function asciiTableBlock(markdown: string): RichTextBlock {
  return preformattedRichText(markdown, undefined);
}

function flagDataTableHeaderUrlLosses(cell: MdastTableCell, ctx: ConversionContext): void {
  for (const { nodeType, url } of tableCellUrls(cell, ctx)) {
    ctx.degradations.add({
      nodeType,
      from: url,
      to: "label_only",
      reason: "data_table headers require raw text; URL dropped",
      path: ctx.path,
    });
  }
}

function flagMarkdownImageSubstitutions(table: Table, ctx: ConversionContext): void {
  for (const row of table.children) {
    for (const cell of row.children) {
      for (const { nodeType, url } of tableCellUrls(cell, ctx)) {
        if (nodeType !== "image") {
          continue;
        }
        ctx.degradations.add({
          nodeType,
          from: url,
          to: "link",
          reason: "Slack renders table fallback images in a markdown block as link text",
          path: ctx.path,
        });
      }
    }
  }
}

function tableCellUrls(cell: MdastTableCell, ctx: ConversionContext): FlattenedUrl[] {
  const urls: FlattenedUrl[] = [];
  collectFlattenedUrls(cell, urls);
  const pending: unknown[] = [...cell.children];
  const seen = new WeakSet<object>();
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === null || typeof current !== "object" || seen.has(current)) {
      continue;
    }
    seen.add(current);
    const node = current as {
      readonly type?: string;
      readonly identifier?: string;
      readonly children?: ReadonlyArray<unknown>;
    };
    if (
      (node.type === "linkReference" || node.type === "imageReference") &&
      typeof node.identifier === "string"
    ) {
      const definition = ctx.definitions.get(node.identifier.toLowerCase());
      if (definition !== undefined) {
        urls.push({
          nodeType: node.type === "linkReference" ? "link" : "image",
          url: definition.url,
        });
      }
    }
    if (Array.isArray(node.children)) {
      pending.push(...node.children);
    }
  }
  return urls;
}
