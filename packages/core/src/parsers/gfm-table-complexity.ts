import type { GfmTableComplexityKind } from "../errors.js";

const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4096;

const LIST_MARKER_RE = /^(?:[*+-]|\d{1,9}[.)])[ \t]+/;
const DELIMITER_CELL_RE = /^:?-+:?$/;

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
  let activeFence: Fence | undefined;
  let activeTable = false;
  let previousColumns = 0;
  let previousLine = 0;
  let totalCells = 0;

  for (const [index, rawLine] of lines.entries()) {
    const line = stripContainerPrefix(rawLine);
    const fence = fenceAtStart(line);
    if (activeFence !== undefined) {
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
    if (fence !== undefined) {
      activeFence = fence;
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
  return {
    marker,
    length,
    restIsBlank: line.slice(index).trim().length === 0,
  };
}

function stripContainerPrefix(line: string): string {
  let index = 0;
  while (index < line.length) {
    while (line[index] === " " || line[index] === "\t") {
      index += 1;
    }
    if (line[index] !== ">") {
      break;
    }
    index += 1;
  }
  return line.slice(index).replace(LIST_MARKER_RE, "");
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
