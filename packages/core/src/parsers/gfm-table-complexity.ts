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
 */
export function findGfmTableComplexityRisk(markdown: string): GfmTableComplexityRisk | undefined {
  const lines = markdown.split(/\r?\n/u);
  let activeFence: ActiveFence | undefined;
  let activeTable = false;
  let blockquoteDepth = 0;
  let innerBlockquoteDepth = 0;
  let previousColumns = 0;
  let previousLine = 0;
  let totalCells = 0;
  // List and footnote continuation indentation belongs to the container, not
  // to an indented code block. A stack keeps nested containers unambiguous.
  const containerContentIndents: number[] = [];

  for (const [index, rawLine] of lines.entries()) {
    if (activeFence !== undefined) {
      const fenceLine = lineInFenceContainer(rawLine, activeFence);
      if (fenceLine !== undefined) {
        const fence =
          fenceLine.indent < CODE_INDENT_COLUMNS ? fenceAtStart(fenceLine.content) : undefined;
        if (
          fence !== undefined &&
          fence.marker === activeFence.marker &&
          fence.length >= activeFence.length &&
          fence.restIsBlank
        ) {
          activeFence = undefined;
        }
        continue;
      }
      // A fenced block cannot outlive its list, footnote, or blockquote
      // container. Reprocess this line as content in the enclosing container.
      activeFence = undefined;
      blockquoteDepth = 0;
      innerBlockquoteDepth = 0;
      containerContentIndents.length = 0;
      activeTable = false;
      previousColumns = 0;
    }

    let blockquoteChanged = false;
    let containerLine: ContainerLine;
    if (continuesIndentContainerBeforeBlockquote(rawLine, containerContentIndents)) {
      containerLine = stripIndentContainerPrefix(rawLine, containerContentIndents);
    } else {
      const blockquote = stripBlockquotePrefix(rawLine);
      blockquoteChanged = blockquote.depth !== blockquoteDepth;
      if (blockquoteChanged) {
        blockquoteDepth = blockquote.depth;
        containerContentIndents.length = 0;
      }
      containerLine = stripIndentContainerPrefix(blockquote.content, containerContentIndents);
    }
    const innerBlockquote = stripBlockquotePrefix(containerLine.content);
    const innerBlockquoteChanged = innerBlockquote.depth !== innerBlockquoteDepth;
    innerBlockquoteDepth = innerBlockquote.depth;
    if (blockquoteChanged || innerBlockquoteChanged || containerLine.boundaryChanged) {
      activeTable = false;
      previousColumns = 0;
    }
    if (containerLine.indent >= CODE_INDENT_COLUMNS) {
      activeTable = false;
      previousColumns = 0;
      continue;
    }
    const line = innerBlockquote.content;
    const fence = fenceAtStart(line);
    if (fence !== undefined) {
      activeFence = {
        marker: fence.marker,
        length: fence.length,
        blockquoteDepth,
        containerIndent: containerContentIndents.at(-1) ?? 0,
        innerBlockquoteDepth,
      };
      activeTable = false;
      previousColumns = 0;
      continue;
    }

    if (line.trim().length === 0) {
      activeTable = false;
      previousColumns = 0;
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
      continue;
    }

    const columns = tableCellCount(line);
    previousColumns = Math.max(1, columns);
    previousLine = index + 1;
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
  readonly innerBlockquoteDepth: number;
}

interface BlockquoteLine {
  readonly content: string;
  readonly depth: number;
}

interface ContainerLine {
  readonly content: string;
  readonly indent: number;
  readonly boundaryChanged: boolean;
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
  if (marker === "`" && rest.includes("`")) {
    return undefined;
  }
  return {
    marker,
    length,
    restIsBlank: rest.trim().length === 0,
  };
}

function lineInFenceContainer(line: string, fence: ActiveFence): ContainerLine | undefined {
  const blockquote = stripBlockquotePrefix(line, fence.blockquoteDepth);
  if (blockquote.depth !== fence.blockquoteDepth) {
    return undefined;
  }
  const firstContent = firstContentIndex(blockquote.content);
  if (firstContent === blockquote.content.length) {
    return fence.innerBlockquoteDepth === 0
      ? { content: "", indent: 0, boundaryChanged: false }
      : undefined;
  }
  const leadingIndent = indentationColumns(blockquote.content, firstContent);
  if (leadingIndent < fence.containerIndent) {
    return undefined;
  }
  const indent = leadingIndent - fence.containerIndent;
  if (fence.innerBlockquoteDepth > 0 && indent >= CODE_INDENT_COLUMNS) {
    return undefined;
  }
  const innerBlockquote = stripBlockquotePrefix(
    blockquote.content.slice(firstContent),
    fence.innerBlockquoteDepth,
  );
  if (innerBlockquote.depth !== fence.innerBlockquoteDepth) {
    return undefined;
  }
  const innerContent = firstContentIndex(innerBlockquote.content);
  return {
    content: innerBlockquote.content.slice(innerContent),
    indent:
      fence.innerBlockquoteDepth === 0
        ? indent
        : indentationColumns(innerBlockquote.content, innerContent),
    boundaryChanged: false,
  };
}

function continuesIndentContainerBeforeBlockquote(
  line: string,
  contentIndents: ReadonlyArray<number>,
): boolean {
  const containerIndent = contentIndents.at(-1);
  if (containerIndent === undefined) {
    return false;
  }
  const firstContent = firstContentIndex(line);
  return firstContent === line.length || indentationColumns(line, firstContent) >= containerIndent;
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
    return { content: "", indent: 0, boundaryChanged: false };
  }

  const leadingIndent = indentationColumns(line, firstContent);
  let boundaryChanged = false;
  while (
    contentIndents.length > 0 &&
    leadingIndent < (contentIndents.at(-1) ?? Number.POSITIVE_INFINITY)
  ) {
    contentIndents.pop();
    boundaryChanged = true;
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
        boundaryChanged: true,
      };
    }
    const marker = listMarkerAt(line, firstContent, leadingIndent);
    if (marker !== undefined) {
      contentIndents.push(marker.contentIndent);
      return {
        content: line.slice(marker.contentIndex),
        indent: marker.remainingIndent,
        boundaryChanged: true,
      };
    }
  }

  return { content: line.slice(firstContent), indent, boundaryChanged };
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
