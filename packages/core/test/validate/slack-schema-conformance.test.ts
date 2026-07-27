import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

/**
 * Slack rejects `raw_text` / `raw_number` cells whose `text` is shorter than one
 * character (documented `minLength: 1`):
 * https://docs.slack.dev/reference/block-kit/blocks/data-table-block
 */
describe("table cells never emit empty text", () => {
  it("fills a blank cell in a table block", async () => {
    const result = await convert("| A | B |\n| - | - |\n| x |  |");
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    const cell = table.rows[1]?.[1];
    expect(cell?.type).toBe("raw_text");
    if (cell?.type !== "raw_text") return;
    expect(cell.text.length).toBeGreaterThanOrEqual(1);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("fills a blank header cell", async () => {
    const result = await convert("|  | B |\n| - | - |\n| x | y |");
    const table = result.blocks.find((b) => b.type === "table");
    if (table?.type !== "table") throw new Error("expected a table block");
    const cell = table.rows[0]?.[0];
    if (cell?.type !== "raw_text") throw new Error("expected a raw_text header cell");
    expect(cell.text.length).toBeGreaterThanOrEqual(1);
  });

  it("fills cells padded into a ragged row", async () => {
    const result = await convert("| A | B |\n| - | - |\n| x |\n| y | z |");
    const table = result.blocks.find((b) => b.type === "table");
    if (table?.type !== "table") throw new Error("expected a table block");
    const padded = table.rows[1]?.[1];
    if (padded?.type !== "raw_text") throw new Error("expected a raw_text padding cell");
    expect(padded.text.length).toBeGreaterThanOrEqual(1);
  });

  it("fills a blank cell in a data_table block", async () => {
    const rows = Array.from(
      { length: 60 },
      (_, i) => `| a${String(i)} | ${i === 2 ? "" : "b"} |`,
    ).join("\n");
    const result = await convert(`| A | B |\n| - | - |\n${rows}`);
    const table = result.blocks.find((b) => b.type === "data_table");
    if (table?.type !== "data_table") throw new Error("expected a data_table block");
    for (const row of table.rows) {
      for (const cell of row) {
        if (cell.type === "raw_text" || cell.type === "raw_number") {
          expect(cell.text.length).toBeGreaterThanOrEqual(1);
        }
      }
    }
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("validateBlocks rejects a hand-crafted empty cell", () => {
    expect(() =>
      validateBlocks([
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "" }]],
        },
      ]),
    ).toThrow(/empty/i);
  });
});
