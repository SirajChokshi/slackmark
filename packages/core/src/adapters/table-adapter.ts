import type { AlignType, RootContent, Table, TableCell as MdastTableCell } from "mdast";
import { toString } from "mdast-util-to-string";

import { assertNever } from "../assert-never.js";
import type {
  Block,
  DataTableBlock,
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
import {
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  type HoistedImage,
  preformattedRichText,
} from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { serializeTableToMarkdown, type TableMarkdownSerialization } from "./table-to-markdown.js";

type PostableLegacyTableCell = Exclude<TableCell, { readonly type: "raw_number" }>;

/**
 * GFM tables → table / data_table / markdown / ASCII fallbacks.
 */
export class TableAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "table";
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const table = normalizeTableRows(node as Table, ctx);
    const serialization = serializeTableToMarkdown(table, ctx.definitions, ctx.footnoteNumbers);
    const rowCount = table.children.length;
    const colCount = table.children[0]?.children.length ?? 0;

    if (colCount > TABLE_MAX_COLS) {
      const cellChars = countEmittedCellChars(table, ctx, "table");
      return markdownThenAscii(table, serialization, cellChars, "Table exceeds 20 columns");
    }

    if (rowCount <= TABLE_PREFERRED_MAX_ROWS) {
      // Match validateBlocks measurement (JSON size for rich_text cells).
      const cellChars = countEmittedCellChars(table, ctx, "table");
      const hoistedImages = countTableHoistableImages(table, ctx);
      return [
        {
          requires: ["tableBlock"],
          budget: { blocks: 1 + hoistedImages, tableChars: cellChars },
          emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
            return buildTableBlocks(table, ctx);
          },
        },
        ...markdownThenAscii(
          table,
          serialization,
          cellChars,
          "tableBlock unavailable or char budget",
        ),
      ];
    }

    // >50 rows → data_table (≤200 data rows)
    const dataRows = Math.max(0, rowCount - 1);
    if (dataRows <= DATA_TABLE_MAX_DATA_ROWS) {
      const preferredTable = truncateRows(table, TABLE_PREFERRED_MAX_ROWS);
      const preferredChars = countEmittedCellChars(preferredTable, ctx, "table");
      const preferredImages = countTableHoistableImages(preferredTable, ctx);
      // data_table headers stay raw_text — count with that mode so budget matches emit.
      const dataTableChars = countEmittedCellChars(table, ctx, "data_table");
      const dataTableImages = countTableHoistableImages(table, ctx);
      return [
        {
          requires: ["dataTable"],
          budget: { blocks: 1 + dataTableImages, dataTableChars },
          emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
            emitCtx.degradations.add({
              nodeType: "table",
              from: "table",
              to: "data_table",
              reason: `Table has ${String(rowCount)} rows (>${String(TABLE_PREFERRED_MAX_ROWS)}); using data_table`,
              path: emitCtx.path,
            });
            return buildDataTableBlocks(table, emitCtx);
          },
        },
        {
          requires: ["tableBlock"],
          budget: { blocks: 1 + preferredImages, tableChars: preferredChars },
          emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
            emitCtx.degradations.add({
              nodeType: "table",
              from: "data_table",
              to: "table",
              reason: "dataTable unavailable; truncating to table block capacity",
              path: emitCtx.path,
            });
            return buildTableBlocks(preferredTable, emitCtx);
          },
        },
        ...markdownThenAscii(table, serialization, dataTableChars, "native table unavailable"),
      ];
    }

    // >200 data rows → split warning + first chunk as data_table / table
    const dataChunk = truncateRows(table, DATA_TABLE_MAX_DATA_ROWS + 1);
    const dataChunkChars = countEmittedCellChars(dataChunk, ctx, "data_table");
    const dataChunkImages = countTableHoistableImages(dataChunk, ctx);
    return [
      {
        requires: ["dataTable"],
        budget: { blocks: 1 + dataChunkImages, dataTableChars: dataChunkChars },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "table",
            from: "table",
            to: "data_table.split",
            reason: `Table has ${String(dataRows)} data rows; emitting first ${String(DATA_TABLE_MAX_DATA_ROWS)}`,
            path: emitCtx.path,
          });
          return buildDataTableBlocks(dataChunk, emitCtx);
        },
      },
      ...markdownThenAscii(table, serialization, dataChunkChars, "oversized table"),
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
  serialization: TableMarkdownSerialization,
  cellChars: number,
  reason: string,
): Candidate[] {
  return [
    {
      requires: ["markdownBlock"],
      budget: { blocks: 1, markdownChars: serialization.markdown.length },
      emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
        ctx.degradations.add({
          nodeType: "table",
          from: "native_table",
          to: "markdown",
          reason,
          path: ctx.path,
        });
        flagSerializedImageSubstitutions(serialization, "link", ctx);
        return [ctx.createMarkdownBlock(serialization.markdown, table)];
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
        flagSerializedImageSubstitutions(serialization, "text", ctx);
        return [asciiTableBlock(serialization.markdown)];
      },
    },
  ];
}

function buildTableBlocks(table: Table, ctx: ConversionContext): ReadonlyArray<Block> {
  const emitted = buildRows(table, ctx, "table");
  const tableBlock: TableBlock = {
    type: "table",
    rows: emitted.rows,
    column_settings: columnSettings(table),
  };
  return [tableBlock, ...emitted.hoistedImages.map((image) => hoistedImageBlock(image, ctx))];
}

/**
 * Emit every cell and flag the blanks that had to be padded to satisfy Slack's
 * `minLength: 1` on `raw_text`/`raw_number` text.
 */
function buildRows(
  table: Table,
  ctx: ConversionContext,
  mode: "table",
): EmittedRows<PostableLegacyTableCell>;
function buildRows(
  table: Table,
  ctx: ConversionContext,
  mode: "data_table",
): EmittedRows<TableCell>;
function buildRows(
  table: Table,
  ctx: ConversionContext,
  mode: "table" | "data_table",
): EmittedRows<TableCell> {
  let padded = 0;
  let conservativeLegacyNumbers = 0;
  let nonFiniteNumbers = 0;
  let unsafeNumbers = 0;
  const hoistedImages: HoistedImage[] = [];
  const rows: TableCell[][] = table.children.map((row, rowIndex) =>
    row.children.map((cell) => {
      if (mode === "data_table" && rowIndex === 0) {
        flagDataTableHeaderUrlLosses(cell, ctx);
      }
      const emitted =
        mode === "data_table"
          ? cellForDataTable(cell, ctx, rowIndex)
          : cellToSlack(cell, ctx, rowIndex === 0, "table");
      hoistedImages.push(...emitted.hoistedImages);
      const numericFallback = emitted.numericFallback;
      switch (numericFallback) {
        case undefined:
          break;
        case "legacy_table":
          conservativeLegacyNumbers += 1;
          break;
        case "non_finite":
          nonFiniteNumbers += 1;
          break;
        case "unsafe":
          unsafeNumbers += 1;
          break;
        default:
          assertNever(numericFallback);
      }
      if (emitted.cell.type === "raw_text" && emitted.cell.text === EMPTY_CELL_TEXT) {
        padded += 1;
      }
      return emitted.cell;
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
  if (conservativeLegacyNumbers > 0) {
    ctx.degradations.add({
      nodeType: "table",
      from: `${String(conservativeLegacyNumbers)} numeric-looking table cells`,
      to: "raw_text cells",
      reason: "Using conservative legacy-table posting shape; exact numeric text preserved",
      path: ctx.path,
    });
  }
  if (nonFiniteNumbers > 0) {
    ctx.degradations.add({
      nodeType: "table",
      from: `${String(nonFiniteNumbers)} non-finite numeric-looking data_table cells`,
      to: "raw_text cells",
      reason: "raw_number requires a finite value; exact numeric text preserved",
      path: ctx.path,
    });
  }
  if (unsafeNumbers > 0) {
    ctx.degradations.add({
      nodeType: "table",
      from: `${String(unsafeNumbers)} unsafe numeric-looking data_table cells`,
      to: "raw_text cells",
      reason: "raw_number would not preserve numeric meaning through JSON; exact text preserved",
      path: ctx.path,
    });
  }
  return { rows, hoistedImages };
}

interface EmittedRows<TCell extends TableCell> {
  readonly rows: ReadonlyArray<ReadonlyArray<TCell>>;
  readonly hoistedImages: ReadonlyArray<HoistedImage>;
}

function buildDataTableBlocks(table: Table, ctx: ConversionContext): ReadonlyArray<Block> {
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
  const emitted = buildRows(table, ctx, "data_table");
  const tableBlock: DataTableBlock = {
    type: "data_table",
    caption,
    rows: emitted.rows,
    page_size: 5,
    row_header_column_index: 0,
  };
  return [tableBlock, ...emitted.hoistedImages.map((image) => hoistedImageBlock(image, ctx))];
}

/**
 * Slack requires at least one character in every `raw_text`/`raw_number` cell
 * (`minLength: 1`), so a blank markdown cell renders as a single space.
 * https://docs.slack.dev/reference/block-kit/blocks/data-table-block
 */
const EMPTY_CELL_TEXT = " ";
const NUMERIC_CELL_RE = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/u;

function cellText(text: string): string {
  return text.length >= TABLE_CELL_MIN_CHARS ? text : EMPTY_CELL_TEXT;
}

type NumericCellParse =
  | { readonly kind: "not_numeric" }
  | { readonly kind: "finite"; readonly text: string; readonly value: number }
  | { readonly kind: "non_finite"; readonly text: string }
  | { readonly kind: "unsafe"; readonly text: string };

type NumericFallback = "legacy_table" | "non_finite" | "unsafe";

function parseNumericCell(text: string): NumericCellParse {
  const lexical = text.trim();
  const match = NUMERIC_CELL_RE.exec(lexical);
  if (match === null) {
    return { kind: "not_numeric" };
  }
  const value = Number(lexical);
  if (!Number.isFinite(value)) {
    return { kind: "non_finite", text: lexical };
  }
  const roundTrip = NUMERIC_CELL_RE.exec(String(value));
  if (Object.is(value, -0) || roundTrip === null || !sameCanonicalDecimal(match, roundTrip)) {
    return { kind: "unsafe", text: lexical };
  }
  return { kind: "finite", text: lexical, value };
}

interface CanonicalDecimal {
  readonly negative: boolean;
  readonly digits: string;
  readonly exponent: number;
}

function sameCanonicalDecimal(left: RegExpExecArray, right: RegExpExecArray): boolean {
  const a = canonicalDecimal(left);
  const b = canonicalDecimal(right);
  return (
    a !== undefined &&
    b !== undefined &&
    a.negative === b.negative &&
    a.digits === b.digits &&
    a.exponent === b.exponent
  );
}

function canonicalDecimal(match: RegExpExecArray): CanonicalDecimal | undefined {
  const integer = match[2];
  if (integer === undefined) {
    return undefined;
  }
  const fraction = match[3] ?? "";
  const combined = `${integer}${fraction}`;
  let first = 0;
  while (first < combined.length && combined[first] === "0") {
    first += 1;
  }
  if (first === combined.length) {
    return { negative: false, digits: "0", exponent: 0 };
  }
  const parsedExponent = Number(match[4] ?? "0");
  if (!Number.isSafeInteger(parsedExponent)) {
    return undefined;
  }
  let last = combined.length;
  while (last > first && combined[last - 1] === "0") {
    last -= 1;
  }
  const exponent = parsedExponent - fraction.length + (combined.length - last);
  if (!Number.isSafeInteger(exponent)) {
    return undefined;
  }
  return {
    negative: match[1] === "-",
    digits: combined.slice(first, last),
    exponent,
  };
}

/** Slack forbids rich_text in data_table headers; keep emission and budget counting aligned. */
function cellForDataTable(
  cell: MdastTableCell,
  ctx: ConversionContext,
  rowIndex: number,
): EmittedTableCell<TableCell> {
  if (rowIndex === 0) {
    const inline = emitPhrasing(cell.children, ctx);
    return {
      cell: { type: "raw_text", text: cellText(toString(cell)) },
      hoistedImages: inline.hoistedImages,
      numericFallback: undefined,
    };
  }
  return cellToSlack(cell, ctx, false, "data_table");
}

interface EmittedTableCell<TCell extends TableCell> {
  readonly cell: TCell;
  readonly hoistedImages: ReadonlyArray<HoistedImage>;
  readonly numericFallback: NumericFallback | undefined;
}

function cellToSlack(
  cell: MdastTableCell,
  ctx: ConversionContext,
  header: boolean,
  mode: "table",
): EmittedTableCell<PostableLegacyTableCell>;
function cellToSlack(
  cell: MdastTableCell,
  ctx: ConversionContext,
  header: boolean,
  mode: "data_table",
): EmittedTableCell<TableCell>;
function cellToSlack(
  cell: MdastTableCell,
  ctx: ConversionContext,
  header: boolean,
  mode: "table" | "data_table",
): EmittedTableCell<TableCell> {
  // Emit the cell through the shared inline pipeline so Slack entity tokens
  // (<@U…>, <!here>), emoji shortcodes, mention resolvers, and labeled links
  // are converted instead of landing in raw_text as literal source text. A
  // cell that reduces to one unstyled text element stays raw_text, or
  // raw_number where data_table supports posting it.
  const inline = emitPhrasing(cell.children, ctx);
  const single = inline.elements.length === 1 ? inline.elements[0] : undefined;
  const isEmpty = inline.elements.length === 0;
  const isSingleUnstyledText = single?.type === "text" && single.style === undefined;
  const plainText = isEmpty ? toString(cell) : isSingleUnstyledText ? single.text : undefined;
  if (plainText !== undefined) {
    // Header row titles must stay text — numeric-looking labels like "2024" are not values.
    if (header) {
      return {
        cell: { type: "raw_text", text: cellText(plainText) },
        hoistedImages: inline.hoistedImages,
        numericFallback: undefined,
      };
    }
    const numeric = parseNumericCell(plainText);
    if (numeric.kind === "not_numeric") {
      return {
        cell: { type: "raw_text", text: cellText(plainText) },
        hoistedImages: inline.hoistedImages,
        numericFallback: undefined,
      };
    }
    switch (mode) {
      case "table":
        return {
          cell: { type: "raw_text", text: numeric.text },
          hoistedImages: inline.hoistedImages,
          numericFallback: "legacy_table",
        };
      case "data_table":
        switch (numeric.kind) {
          case "finite":
            return {
              cell: { type: "raw_number", value: numeric.value, text: numeric.text },
              hoistedImages: inline.hoistedImages,
              numericFallback: undefined,
            };
          case "non_finite":
            return {
              cell: { type: "raw_text", text: numeric.text },
              hoistedImages: inline.hoistedImages,
              numericFallback: "non_finite",
            };
          case "unsafe":
            return {
              cell: { type: "raw_text", text: numeric.text },
              hoistedImages: inline.hoistedImages,
              numericFallback: "unsafe",
            };
          default:
            return assertNever(numeric);
        }
      default:
        return assertNever(mode);
    }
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
  return { cell: rich, hoistedImages: inline.hoistedImages, numericFallback: undefined };
}

function columnSettings(table: Table): ReadonlyArray<TableColumnSetting> | undefined {
  const align = table.align ?? [];
  const colCount = table.children[0]?.children.length ?? 0;
  const settings: TableColumnSetting[] = [];
  let lastConfigured = -1;
  for (let i = 0; i < colCount; i += 1) {
    const a = align[i] as AlignType | null | undefined;
    const long = table.children.some(
      (row) =>
        toString(row.children[i] ?? { type: "text", value: "" }).length > TABLE_CELL_WRAP_THRESHOLD,
    );
    const alignVal = a === "left" || a === "center" || a === "right" ? a : undefined;
    settings.push({
      align: alignVal,
      is_wrapped: long ? true : undefined,
    });
    if (alignVal !== undefined || long) {
      lastConfigured = i;
    }
  }
  return lastConfigured < 0 ? undefined : settings.slice(0, lastConfigured + 1);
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
          : cellToSlack(cell, probe, rowIndex === 0, "table");
      n += tableCellCharCount(emitted.cell);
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

function flagSerializedImageSubstitutions(
  serialization: TableMarkdownSerialization,
  destination: "link" | "text",
  ctx: ConversionContext,
): void {
  for (const image of serialization.images) {
    ctx.degradations.add({
      nodeType: "image",
      from: image.url,
      to: destination,
      reason:
        destination === "link"
          ? "Slack renders table fallback images in a markdown block as link text"
          : "Preformatted table fallback renders image Markdown as literal text",
      path: ctx.path,
    });
  }
}

function tableCellUrls(cell: MdastTableCell, ctx: ConversionContext): FlattenedUrl[] {
  const urls: FlattenedUrl[] = [];
  collectFlattenedUrls(cell, urls, ctx.definitions);
  return urls;
}

function countTableHoistableImages(table: Table, ctx: ConversionContext): number {
  let count = 0;
  for (const row of table.children) {
    for (const cell of row.children) {
      count += countHoistableImages(cell.children, ctx);
    }
  }
  return count;
}
