import { CHART_POINTS_MAX } from "../constants.js";
import type { MermaidChartParser, MermaidParseResult, MermaidXyChartAst } from "../types.js";
import { parseJsonStableNumber } from "./json-stable-number.js";

const COMMENT_RE = /%%[^\n]{0,500}/g;
const NUM = String.raw`-?\d+(?:\.\d+)?`;
const NUM_LIST_RE = new RegExp(String.raw`\[\s*((?:${NUM}\s*,\s*)*${NUM})\s*\]`);
// Mermaid 11.16's `alphaNumToken` is deliberately narrower than arbitrary non-comma text.
const UNQUOTED_CATEGORY_RE = /^[A-Za-z0-9&+=*.#_-]+$/;
const WHITESPACE_RE = /\s/;
const XY_TEXT_MAX_CHARS = 200;

/**
 * Parses mermaid `xychart-beta` grammar (categories, bar/line series).
 */
export class MermaidXyChartParser implements MermaidChartParser {
  parse(source: string): MermaidParseResult {
    const cleaned = source.replace(COMMENT_RE, "");
    const lines = cleaned.split(/\r?\n/);
    let title: string | undefined;
    let categories: string[] = [];
    let xLabel: string | undefined;
    let yLabel: string | undefined;
    const bars: number[][] = [];
    const linesSeries: number[][] = [];
    let seenHeader = false;

    for (const raw of lines) {
      const line = raw.trim();
      if (line.length === 0) {
        continue;
      }
      if (!seenHeader) {
        if (!/^\s*xychart-beta\b/i.test(line)) {
          return { ok: false, reason: "Not an xychart-beta diagram" };
        }
        seenHeader = true;
        continue;
      }

      const titleM =
        /^\s*title\s+"([^"]{0,200})"\s*$/i.exec(line) ?? /^\s*title\s+(.+)\s*$/i.exec(line);
      if (titleM !== null) {
        title = (titleM[1] ?? "").trim();
        continue;
      }

      if (/^\s*x-axis\b/i.test(line)) {
        const categoricalAxis = parseCategoricalXAxis(line);
        if (categoricalAxis !== undefined) {
          categories = categoricalAxis.categories;
          xLabel = categoricalAxis.label;
          continue;
        }
        const rangeM = new RegExp(
          String.raw`x-axis\s+(?:"([^"]{0,200})"\s+)?(${NUM})\s*-->\s*(${NUM})`,
          "i",
        ).exec(line);
        if (rangeM !== null) {
          xLabel = rangeM[1];
          const min = Number(rangeM[2]);
          const max = Number(rangeM[3]);
          if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
            return { ok: false, reason: `Invalid x-axis range: ${line}` };
          }
          const span = max - min + 1;
          if (span > CHART_POINTS_MAX) {
            return {
              ok: false,
              reason: `x-axis range has ${String(span)} points (max ${String(CHART_POINTS_MAX)})`,
            };
          }
          categories = [];
          for (let i = min; i <= max; i += 1) {
            categories.push(String(i));
          }
          continue;
        }
        return { ok: false, reason: `Invalid x-axis: ${line}` };
      }

      if (/^\s*y-axis\b/i.test(line)) {
        const ym = new RegExp(
          String.raw`y-axis\s+(?:"([^"]{0,200})"\s+)?(?:(${NUM})\s*-->\s*(${NUM}))?`,
          "i",
        ).exec(line);
        if (ym !== null) {
          yLabel = ym[1];
          continue;
        }
        return { ok: false, reason: `Invalid y-axis: ${line}` };
      }

      const seriesKind = /^\s*bar\b/i.test(line)
        ? "bar"
        : /^\s*line\b/i.test(line)
          ? "line"
          : undefined;
      if (seriesKind !== undefined) {
        const nums = NUM_LIST_RE.exec(line);
        if (nums === null) {
          return { ok: false, reason: `Invalid ${seriesKind} series: ${line}` };
        }
        const values = parseFiniteNumberList(nums[1] ?? "");
        if (values === undefined) {
          return { ok: false, reason: `JSON-unstable ${seriesKind} series: ${line}` };
        }
        (seriesKind === "bar" ? bars : linesSeries).push(values);
        continue;
      }

      return { ok: false, reason: `Unrecognized xychart line: ${line}` };
    }

    if (!seenHeader) {
      return { ok: false, reason: "Missing xychart-beta header" };
    }
    if (categories.length === 0) {
      return { ok: false, reason: "xychart missing categories" };
    }
    if (bars.length === 0 && linesSeries.length === 0) {
      return { ok: false, reason: "xychart has no series" };
    }

    const ast: MermaidXyChartAst = {
      kind: "xychart-beta",
      title,
      categories,
      xLabel,
      yLabel,
      bars,
      lines: linesSeries,
    };
    return { ok: true, value: ast };
  }
}

function parseCategoricalXAxis(
  line: string,
): { readonly categories: string[]; readonly label: string | undefined } | undefined {
  let index = skipWhitespace(line, "x-axis".length);
  let label: string | undefined;

  if (line[index] !== "[") {
    if (line[index] === '"') {
      const start = index + 1;
      index = start;
      while (index < line.length && line[index] !== '"') {
        index += 1;
      }
      if (index === line.length || index - start > XY_TEXT_MAX_CHARS) {
        return undefined;
      }
      label = line.slice(start, index);
      index += 1;
    } else {
      const start = index;
      while (index < line.length && line[index] !== "[" && !WHITESPACE_RE.test(line[index] ?? "")) {
        index += 1;
      }
      label = line.slice(start, index);
      if (label.length > XY_TEXT_MAX_CHARS || !UNQUOTED_CATEGORY_RE.test(label)) {
        return undefined;
      }
    }
    index = skipWhitespace(line, index);
  }

  const list = parseCategoryList(line, index);
  if (list === undefined || skipWhitespace(line, list.end) !== line.length) {
    return undefined;
  }
  return { categories: list.categories, label };
}

function parseCategoryList(
  value: string,
  start: number,
): { readonly categories: string[]; readonly end: number } | undefined {
  if (value[start] !== "[") {
    return undefined;
  }

  const categories: string[] = [];
  let index = start + 1;

  while (index < value.length) {
    index = skipWhitespace(value, index);
    if (index === value.length || value[index] === "]") {
      return undefined;
    }

    let category: string;
    if (value[index] === '"') {
      const categoryStart = index + 1;
      index = categoryStart;
      while (index < value.length && value[index] !== '"') {
        index += 1;
      }
      if (index === value.length || index - categoryStart > XY_TEXT_MAX_CHARS) {
        return undefined;
      }
      category = value.slice(categoryStart, index);
      index += 1;
    } else {
      const categoryStart = index;
      while (index < value.length && value[index] !== "," && value[index] !== "]") {
        index += 1;
      }
      category = value.slice(categoryStart, index).trim();
      if (category.length > XY_TEXT_MAX_CHARS || !UNQUOTED_CATEGORY_RE.test(category)) {
        return undefined;
      }
    }

    categories.push(category);
    index = skipWhitespace(value, index);
    if (value[index] === "]") {
      return { categories, end: index + 1 };
    }
    if (value[index] !== ",") {
      return undefined;
    }
    index += 1;
  }

  return undefined;
}

function skipWhitespace(value: string, start: number): number {
  let index = start;
  while (index < value.length && WHITESPACE_RE.test(value[index] ?? "")) {
    index += 1;
  }
  return index;
}

function parseFiniteNumberList(inner: string): number[] | undefined {
  const values: number[] = [];
  for (const token of inner.split(",")) {
    const value = parseJsonStableNumber(token.trim());
    if (value === undefined) {
      return undefined;
    }
    values.push(value);
  }
  return values;
}
