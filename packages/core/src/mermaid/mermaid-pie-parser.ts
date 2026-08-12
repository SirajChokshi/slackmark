import type { MermaidChartParser, MermaidParseResult, MermaidPieAst } from "../types.js";
import { parseJsonStableNumber } from "./json-stable-number.js";

const COMMENT_RE = /%%[^\n]{0,500}/g;
const TITLE_RE = /^\s*pie\b(?:\s+showData)?(?:\s+title\s+(.+))?\s*$/i;
const ENTRY_RE = /^\s*"([^"]{1,200})"\s*:\s*(-?\d+(?:\.\d+)?)\s*$/;

/**
 * Parses mermaid `pie` diagram grammar into a structured AST.
 */
export class MermaidPieParser implements MermaidChartParser {
  parse(source: string): MermaidParseResult {
    const cleaned = source.replace(COMMENT_RE, "");
    const lines = cleaned.split(/\r?\n/);
    let title: string | undefined;
    const segments: Array<{ label: string; value: number }> = [];
    let seenHeader = false;

    for (const raw of lines) {
      const line = raw.trim();
      if (line.length === 0) {
        continue;
      }
      if (!seenHeader) {
        if (!/^\s*pie\b/i.test(line)) {
          return { ok: false, reason: "Not a pie diagram" };
        }
        seenHeader = true;
        const tm = TITLE_RE.exec(line);
        const titlePart = tm?.[1]?.trim();
        if (titlePart !== undefined && titlePart.length > 0) {
          title = titlePart;
        }
        continue;
      }

      // Optional standalone title line: title Foo
      const titleLine = /^\s*title\s+(.+)\s*$/i.exec(line);
      if (titleLine !== null && title === undefined) {
        title = (titleLine[1] ?? "").trim();
        continue;
      }

      const em = ENTRY_RE.exec(line);
      if (em === null) {
        return { ok: false, reason: `Invalid pie entry: ${line}` };
      }
      const label = em[1] ?? "";
      const token = em[2] ?? "";
      const value = parseJsonStableNumber(token);
      if (value === undefined || !(value > 0)) {
        return { ok: false, reason: `Pie values must be > 0 (got ${String(Number(token))})` };
      }
      segments.push({ label, value });
    }

    if (!seenHeader) {
      return { ok: false, reason: "Missing pie header" };
    }
    if (segments.length === 0) {
      return { ok: false, reason: "Pie has no segments" };
    }

    const ast: MermaidPieAst = {
      kind: "pie",
      title,
      segments,
    };
    return { ok: true, value: ast };
  }
}
