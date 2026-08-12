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

/**
 * Slack's live validator rejects null column settings, despite the table docs
 * still recommending null placeholders. The live validator accepts finite
 * raw_number cells in both legacy table and data_table receive shapes.
 */
describe("table receive shapes", () => {
  it("rejects null column settings and accepts object placeholders", () => {
    const rows = [[{ type: "raw_text", text: "value" }]];
    expect(() => validateBlocks([{ type: "table", rows, column_settings: [null] }])).toThrow(
      /column_settings\[0\].*expected object/u,
    );
    expect(() => validateBlocks([{ type: "table", rows, column_settings: [{}] }])).not.toThrow();
  });

  it("accepts finite raw_number in table and data_table blocks", () => {
    const numeric = { type: "raw_number", value: 42, text: "42" };
    expect(() => validateBlocks([{ type: "table", rows: [[numeric]] }])).not.toThrow();
    expect(() =>
      validateBlocks([
        {
          type: "data_table",
          caption: "Numbers",
          rows: [[{ type: "raw_text", text: "Value" }], [numeric]],
        },
      ]),
    ).not.toThrow();
  });

  it("rejects non-finite raw_number values in either table shape", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const numeric = { type: "raw_number", value, text: String(value) };
      expect(() => validateBlocks([{ type: "table", rows: [[numeric]] }])).toThrow(
        /expected finite number/u,
      );
      expect(() =>
        validateBlocks([
          {
            type: "data_table",
            caption: "Numbers",
            rows: [[{ type: "raw_text", text: "Value" }], [numeric]],
          },
        ]),
      ).toThrow(/expected finite number/u);
    }
  });

  it("rejects JSON-mutating negative-zero raw_number values", () => {
    const numeric = { type: "raw_number", value: -0, text: "-0" };
    expect(() => validateBlocks([{ type: "table", rows: [[numeric]] }])).toThrow(
      /expected finite number/u,
    );
    expect(() =>
      validateBlocks([
        {
          type: "data_table",
          caption: "Numbers",
          rows: [[{ type: "raw_text", text: "Value" }], [numeric]],
        },
      ]),
    ).toThrow(/expected finite number/u);
  });
});
