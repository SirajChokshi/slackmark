import { CHART_POINTS_MAX } from "../constants.js";
import type { MermaidChartParser, MermaidParseResult, MermaidXyChartAst } from "../types.js";

const COMMENT_RE = /%%[^\n]{0,500}/g;
const NUM = String.raw`-?\d+(?:\.\d+)?`;
const NUM_LIST_RE = new RegExp(String.raw`\[\s*((?:${NUM}\s*,\s*)*${NUM})\s*\]`);
const STR_LIST_RE = /\[\s*((?:"[^"]{0,200}"\s*,\s*)*"[^"]{0,200}")\s*\]/;

/**
 * Parses mermaid `xychart-beta` grammar (categories, bar/line series).
 */
export class MermaidXyChartParser implements MermaidChartParser {
  readonly diagramType: "xychart-beta";

  constructor() {
    this.diagramType = "xychart-beta";
  }

  parse(source: string): MermaidParseResult {
    const cleaned = source.replace(COMMENT_RE, "");
    const lines = cleaned.split(/\r?\n/);
    let title: string | undefined;
    let categories: string[] = [];
    let xLabel: string | undefined;
    let yLabel: string | undefined;
    let yMin: number | undefined;
    let yMax: number | undefined;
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
        const strList = STR_LIST_RE.exec(line);
        if (strList !== null) {
          categories = parseStringList(strList[1] ?? "");
          const labelM = /^\s*x-axis\s+"([^"]{0,200})"\s+/i.exec(line);
          if (labelM !== null) {
            xLabel = labelM[1];
          }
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
          if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) {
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
          if (ym[2] !== undefined && ym[3] !== undefined) {
            yMin = Number(ym[2]);
            yMax = Number(ym[3]);
          }
          continue;
        }
        return { ok: false, reason: `Invalid y-axis: ${line}` };
      }

      if (/^\s*bar\b/i.test(line)) {
        const nums = NUM_LIST_RE.exec(line);
        if (nums === null) {
          return { ok: false, reason: `Invalid bar series: ${line}` };
        }
        bars.push(parseNumberList(nums[1] ?? ""));
        continue;
      }

      if (/^\s*line\b/i.test(line)) {
        const nums = NUM_LIST_RE.exec(line);
        if (nums === null) {
          return { ok: false, reason: `Invalid line series: ${line}` };
        }
        linesSeries.push(parseNumberList(nums[1] ?? ""));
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
      yMin,
      yMax,
      bars,
      lines: linesSeries,
    };
    return { ok: true, value: ast };
  }
}

function parseStringList(inner: string): string[] {
  const out: string[] = [];
  const re = /"([^"]{0,200})"/g;
  let m: RegExpExecArray | null = re.exec(inner);
  while (m !== null) {
    out.push(m[1] ?? "");
    m = re.exec(inner);
  }
  return out;
}

function parseNumberList(inner: string): number[] {
  return inner
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => Number(s));
}
