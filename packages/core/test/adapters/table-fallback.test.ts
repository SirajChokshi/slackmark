import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

function makeTable(rows: number, cols: number): string {
  const header = Array.from({ length: cols }, (_, i) => `h${String(i)}`).join(" | ");
  const sep = Array.from({ length: cols }, () => "---").join(" | ");
  const body = Array.from({ length: rows - 1 }, (_, r) =>
    Array.from({ length: cols }, (_, c) => `${String(r)}:${String(c)}`).join(" | "),
  );
  return `| ${header} |\n| ${sep} |\n${body.map((r) => `| ${r} |`).join("\n")}`;
}

describe("table fallbacks", () => {
  it("uses table block for ≤50 rows", async () => {
    const result = await convert(makeTable(3, 2));
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(true);
  });

  it("uses data_table for >50 rows", async () => {
    const result = await convert(`## People\n\n${makeTable(60, 2)}`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "data_table")).toBe(true);
    expect(result.degradations.some((d) => d.to === "data_table")).toBe(true);
  });

  it("falls back when tableBlock off", async () => {
    const result = await convert(makeTable(3, 2), {
      capabilities: "2025-02",
    });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(false);
    expect(result.blocks.some((b) => b.type === "markdown" || b.type === "rich_text")).toBe(true);
  });

  it("falls back for >20 columns", async () => {
    const result = await convert(makeTable(3, 21));
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(false);
    expect(result.degradations.length).toBeGreaterThan(0);
  });

  it("pads rows with fewer cells than the header to the header width", async () => {
    const result = await convert(`| a | b | c |
| --- | --- | --- |
| 1 |
| 2 | 3 |`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    expect(table.rows.map((row) => row.length)).toEqual([3, 3, 3]);
    expect(table.rows[1]).toEqual([
      { type: "raw_number", value: 1, text: "1" },
      { type: "raw_text", text: "" },
      { type: "raw_text", text: "" },
    ]);
    expect(table.column_settings?.length).toBe(3);
  });

  it("drops cells beyond the header column count with a degradation", async () => {
    const result = await convert(`| only |
| --- |
| 1 | extra | more |`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    expect(table.rows.map((row) => row.length)).toEqual([1, 1]);
    expect(JSON.stringify(table.rows)).not.toContain("extra");
    expect(
      result.degradations.some(
        (d) => d.nodeType === "table" && d.reason.includes("header column count"),
      ),
    ).toBe(true);
  });

  it("normalizes ragged rows in the markdown fallback too", async () => {
    const result = await convert("| a | b | c |\n| --- | --- | --- |\n| 1 |", {
      capabilities: "2025-02",
    });
    validateBlocks(result.blocks);
    const md = result.blocks.find((b) => b.type === "markdown");
    expect(md?.type).toBe("markdown");
    if (md?.type !== "markdown") return;
    const lines = md.text.split("\n");
    expect(lines.every((line) => line.split("|").length === lines[0]?.split("|").length)).toBe(
      true,
    );
  });

  it("keeps numeric-looking header cells as text", async () => {
    const md = `| 2024 | Name |
| --- | --- |
| 100 | Alice |`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    const header = table.rows[0]?.[0];
    expect(header?.type).toBe("raw_text");
    if (header?.type === "raw_text") {
      expect(header.text).toContain("2024");
    }
    const value = table.rows[1]?.[0];
    expect(value?.type).toBe("raw_number");
  });
});
