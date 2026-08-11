import type { GfmTableComplexityKind } from "../errors.js";

const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4096;

const DELIMITER_CELL_RE = /^:?-+:?$/;
const CODE_INDENT_COLUMNS = 4;
const MAX_CONTAINER_INDENT_COLUMNS = 3;
const TAB_SIZE = 4;

export interface GfmTableComplexityRisk {
  readonly kind: GfmTableComplexityKind;
  readonly line: number;
  readonly observed: number;
  readonly limit: number;
}

/**
 * Bound work in remark-gfm's quadratic table event-editing path before parsing.
 *
 * The cell budget preserves Slack's largest native table shape (20 columns by
 * 200 data rows, plus header and delimiter rows). The wider column budget is
 * intentionally much larger than Slack's 20-column output limit so ordinary
 * GFM tables continue through the normal structured fallback ladder.
 *
 * Fenced code cannot outlive the blockquote or list/footnote that opened it.
 * Recording that opening container (without extra nested-container state) is
 * the admission check for mixed list/blockquote/fence documents: lines that
 * leave the container are reprocessed as real flow, never skipped as fence
 * body. See CommonMark 4.5 and 5.1.
 */
export function findGfmTableComplexityRisk(markdown: string): GfmTableComplexityRisk | undefined {
  const lines = markdown.split(/\r?\n/u);
  let activeFence: ActiveFence | undefined;
  let activeTable = false;
  let blockquoteDepth = 0;
  let previousColumns = 0;
  let previousLine = 0;
  let totalCells = 0;
  // List and footnote continuation indentation belongs to the container, not
  // to an indented code block. A stack keeps nested containers unambiguous.
  const containerContentIndents: number[] = [];

  let index = 0;
  while (index < lines.length) {
    const rawLine = lines[index] ?? "";
    if (activeFence !== undefined) {
      const fenceBody = fenceBodyIfContainerContinues(rawLine, activeFence);
      if (fenceBody === undefined) {
        // The opening container ended. Reprocess this line as flow content.
        activeFence = undefined;
        activeTable = false;
        previousColumns = 0;
        continue;
      }
      const closer = fenceAtStart(fenceBody);
      if (
        closer !== undefined &&
        closer.marker === activeFence.marker &&
        closer.length >= activeFence.length &&
        closer.restIsBlank
      ) {
        activeFence = undefined;
      }
      index += 1;
      continue;
    }

    const blockquote = stripBlockquotePrefix(rawLine);
    if (blockquote.depth !== blockquoteDepth) {
      blockquoteDepth = blockquote.depth;
      containerContentIndents.length = 0;
    }
    const containerLine = stripIndentContainerPrefix(blockquote.content, containerContentIndents);
    if (containerLine.indent >= CODE_INDENT_COLUMNS) {
      activeTable = false;
      previousColumns = 0;
      index += 1;
      continue;
    }
    const line = containerLine.content;
    const fence = fenceAtStart(line);
    if (fence !== undefined) {
      activeFence = {
        marker: fence.marker,
        length: fence.length,
        blockquoteDepth,
        containerIndent: containerContentIndents.at(-1) ?? 0,
      };
      activeTable = false;
      previousColumns = 0;
      index += 1;
      continue;
    }

    if (line.trim().length === 0) {
      activeTable = false;
      previousColumns = 0;
      index += 1;
      continue;
    }

    if (activeTable) {
      const rowCells = Math.max(1, tableCellCount(line));
      if (rowCells > GFM_TABLE_PARSE_MAX_COLUMNS) {
        return {
          kind: "columns",
          line: index + 1,
          observed: rowCells,
          limit: GFM_TABLE_PARSE_MAX_COLUMNS,
        };
      }
      totalCells += rowCells;
      if (totalCells > GFM_TABLE_PARSE_MAX_CELLS) {
        return {
          kind: "cells",
          line: index + 1,
          observed: totalCells,
          limit: GFM_TABLE_PARSE_MAX_CELLS,
        };
      }
      index += 1;
      continue;
    }

    const delimiterColumns = delimiterColumnCount(line);
    const headerMatchesDelimiter =
      delimiterColumns > 0 &&
      previousColumns > 0 &&
      (delimiterColumns === previousColumns || delimiterColumns + 1 === previousColumns);
    if (headerMatchesDelimiter) {
      if (delimiterColumns > GFM_TABLE_PARSE_MAX_COLUMNS) {
        return {
          kind: "columns",
          line: previousLine,
          observed: delimiterColumns,
          limit: GFM_TABLE_PARSE_MAX_COLUMNS,
        };
      }
      totalCells += delimiterColumns * 2;
      if (totalCells > GFM_TABLE_PARSE_MAX_CELLS) {
        return {
          kind: "cells",
          line: previousLine,
          observed: totalCells,
          limit: GFM_TABLE_PARSE_MAX_CELLS,
        };
      }
      activeTable = true;
      previousColumns = 0;
      index += 1;
      continue;
    }

    const columns = tableCellCount(line);
    previousColumns = Math.max(1, columns);
    previousLine = index + 1;
    index += 1;
  }

  return undefined;
}

interface Fence {
  readonly marker: "`" | "~";
  readonly length: number;
  readonly restIsBlank: boolean;
}

interface ActiveFence {
  readonly marker: "`" | "~";
  readonly length: number;
  readonly blockquoteDepth: number;
  readonly containerIndent: number;
}

interface BlockquoteLine {
  readonly content: string;
  readonly depth: number;
}

interface ContainerLine {
  readonly content: string;
  readonly indent: number;
}

interface IndentContainerMarker {
  readonly contentIndent: number;
  readonly contentIndex: number;
  readonly remainingIndent: number;
}

function fenceAtStart(line: string): Fence | undefined {
  let index = 0;
  while (index < line.length && index < 3 && line[index] === " ") {
    index += 1;
  }
  const marker = line[index];
  if (marker !== "`" && marker !== "~") {
    return undefined;
  }
  const start = index;
  while (line[index] === marker) {
    index += 1;
  }
  const length = index - start;
  if (length < 3) {
    return undefined;
  }
  const rest = line.slice(index);
  // CommonMark 4.5: a backtick fence's info string cannot contain a backtick.
  // Treating ` ```bad`info ` as an opener would swallow following tables.
  if (marker === "`" && rest.includes("`")) {
    return undefined;
  }
  return {
    marker,
    length,
    restIsBlank: rest.trim().length === 0,
  };
}

function fenceBodyIfContainerContinues(line: string, fence: ActiveFence): string | undefined {
  const blockquote = stripBlockquotePrefix(line, fence.blockquoteDepth);
  if (blockquote.depth !== fence.blockquoteDepth) {
    return undefined;
  }
  const firstContent = firstContentIndex(blockquote.content);
  if (firstContent === blockquote.content.length) {
    // Unmarked blanks end a blockquote fence; they stay inside a list or
    // top-level fence until a later line drops below the container indent.
    return fence.blockquoteDepth === 0 ? "" : undefined;
  }
  const leadingIndent = indentationColumns(blockquote.content, firstContent);
  if (leadingIndent < fence.containerIndent) {
    return undefined;
  }
  return sliceAfterColumns(blockquote.content, fence.containerIndent);
}

function stripBlockquotePrefix(line: string, maxDepth = Number.POSITIVE_INFINITY): BlockquoteLine {
  let index = 0;
  let depth = 0;
  while (index < line.length && depth < maxDepth) {
    let markerIndex = index;
    let indent = 0;
    while (markerIndex < line.length) {
      const nextIndent = advanceColumn(indent, line[markerIndex]);
      if (nextIndent === undefined || nextIndent > MAX_CONTAINER_INDENT_COLUMNS) {
        break;
      }
      indent = nextIndent;
      markerIndex += 1;
    }
    if (line[markerIndex] !== ">") {
      break;
    }
    index = markerIndex + 1;
    if (line[index] === " " || line[index] === "\t") {
      index += 1;
    }
    depth += 1;
  }
  return { content: line.slice(index), depth };
}

function stripIndentContainerPrefix(line: string, contentIndents: number[]): ContainerLine {
  const firstContent = firstContentIndex(line);
  if (firstContent === line.length) {
    return { content: "", indent: 0 };
  }

  const leadingIndent = indentationColumns(line, firstContent);
  while (
    contentIndents.length > 0 &&
    leadingIndent < (contentIndents.at(-1) ?? Number.POSITIVE_INFINITY)
  ) {
    contentIndents.pop();
  }

  const parentIndent = contentIndents.at(-1) ?? 0;
  const indent = leadingIndent - parentIndent;
  if (indent <= MAX_CONTAINER_INDENT_COLUMNS) {
    const footnote = footnoteMarkerAt(line, firstContent, leadingIndent);
    if (footnote !== undefined) {
      contentIndents.push(footnote.contentIndent);
      return {
        content: line.slice(footnote.contentIndex),
        indent: footnote.remainingIndent,
      };
    }
    const marker = listMarkerAt(line, firstContent, leadingIndent);
    if (marker !== undefined) {
      contentIndents.push(marker.contentIndent);
      return {
        content: line.slice(marker.contentIndex),
        indent: marker.remainingIndent,
      };
    }
  }

  return { content: line.slice(firstContent), indent };
}

function footnoteMarkerAt(
  line: string,
  start: number,
  markerColumn: number,
): IndentContainerMarker | undefined {
  if (line[start] !== "[" || line[start + 1] !== "^") {
    return undefined;
  }
  const markerEnd = line.indexOf("]:", start + 2);
  if (markerEnd === -1 || markerEnd === start + 2) {
    return undefined;
  }

  let contentIndex = markerEnd + 2;
  while (line[contentIndex] === " " || line[contentIndex] === "\t") {
    contentIndex += 1;
  }
  return {
    contentIndent: markerColumn + CODE_INDENT_COLUMNS,
    contentIndex,
    remainingIndent: 0,
  };
}

function listMarkerAt(
  line: string,
  start: number,
  markerColumn: number,
): IndentContainerMarker | undefined {
  let markerEnd = start;
  const first = line[markerEnd];
  if (first === "*" || first === "+" || first === "-") {
    markerEnd += 1;
  } else {
    let digits = 0;
    while (digits < 9 && isAsciiDigit(line[markerEnd])) {
      markerEnd += 1;
      digits += 1;
    }
    if (digits === 0 || (line[markerEnd] !== "." && line[markerEnd] !== ")")) {
      return undefined;
    }
    markerEnd += 1;
  }

  const afterMarker = line[markerEnd];
  if (afterMarker !== undefined && afterMarker !== " " && afterMarker !== "\t") {
    return undefined;
  }

  const markerWidth = markerEnd - start;
  let contentIndex = markerEnd;
  let contentColumn = markerColumn + markerWidth;
  while (line[contentIndex] === " " || line[contentIndex] === "\t") {
    const nextColumn = advanceColumn(contentColumn, line[contentIndex]);
    if (nextColumn === undefined) {
      break;
    }
    contentColumn = nextColumn;
    contentIndex += 1;
  }

  const padding = contentColumn - (markerColumn + markerWidth);
  const effectivePadding =
    padding === 0 || padding > CODE_INDENT_COLUMNS || contentIndex === line.length ? 1 : padding;
  return {
    contentIndent: markerColumn + markerWidth + effectivePadding,
    contentIndex,
    remainingIndent: padding > CODE_INDENT_COLUMNS ? padding - 1 : 0,
  };
}

function sliceAfterColumns(line: string, columns: number): string {
  if (columns <= 0) {
    return line;
  }
  let index = 0;
  let column = 0;
  while (index < line.length && column < columns) {
    const next = advanceColumn(column, line[index]);
    if (next === undefined) {
      return line.slice(index);
    }
    column = next;
    index += 1;
  }
  return line.slice(index);
}

function indentationColumns(line: string, end: number): number {
  let columns = 0;
  for (let index = 0; index < end; index += 1) {
    columns = advanceColumn(columns, line[index]) ?? columns;
  }
  return columns;
}

function advanceColumn(column: number, character: string | undefined): number | undefined {
  if (character === " ") {
    return column + 1;
  }
  if (character === "\t") {
    return column + (TAB_SIZE - (column % TAB_SIZE));
  }
  return undefined;
}

function isAsciiDigit(character: string | undefined): boolean {
  return character !== undefined && character >= "0" && character <= "9";
}

function tableCellCount(line: string): number {
  const start = firstContentIndex(line);
  const end = lastContentIndex(line);
  if (start > end) {
    return 0;
  }

  let dividers = 0;
  let backslashes = 0;
  for (let index = start; index <= end; index += 1) {
    const character = line[index];
    if (character === "\\") {
      backslashes += 1;
      continue;
    }
    if (character === "|" && backslashes % 2 === 0) {
      dividers += 1;
    }
    backslashes = 0;
  }
  if (dividers === 0) {
    return 0;
  }

  const hasLeadingDivider = line[start] === "|";
  const hasTrailingDivider = line[end] === "|" && trailingPipeIsUnescaped(line, start, end);
  return dividers + 1 - Number(hasLeadingDivider) - Number(hasTrailingDivider);
}

function delimiterColumnCount(line: string): number {
  const trimmed = line.trim();
  const parts = trimmed.split("|");
  if (parts.length < 2) {
    return trimmed.includes(":") && DELIMITER_CELL_RE.test(trimmed) ? 1 : 0;
  }
  if (parts[0]?.trim().length === 0) {
    parts.shift();
  }
  if (parts.at(-1)?.trim().length === 0) {
    parts.pop();
  }
  if (parts.length === 0) {
    return 0;
  }
  for (const part of parts) {
    if (!DELIMITER_CELL_RE.test(part.trim())) {
      return 0;
    }
  }
  return parts.length;
}

function firstContentIndex(line: string): number {
  let index = 0;
  while (index < line.length && (line[index] === " " || line[index] === "\t")) {
    index += 1;
  }
  return index;
}

function lastContentIndex(line: string): number {
  let index = line.length - 1;
  while (index >= 0 && (line[index] === " " || line[index] === "\t")) {
    index -= 1;
  }
  return index;
}

function trailingPipeIsUnescaped(line: string, start: number, end: number): boolean {
  let backslashes = 0;
  let index = end - 1;
  while (index >= start && line[index] === "\\") {
    backslashes += 1;
    index -= 1;
  }
  return backslashes % 2 === 0;
}
