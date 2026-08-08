import { describe, expect, it } from "vitest";

import { convert, type TableCell, validateBlocks } from "../../src/index.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

const HUGE_DECIMAL = "9".repeat(309);
const MAX_FINITE = "1.7976931348623157e308";
const MIN_SUBNORMAL = "5e-324";
const UNDERFLOW = "1e-324";
const MAX_SAFE_INTEGER = "9007199254740991";
const ABOVE_SAFE_INTEGER = "9007199254740993";

function cellByText(cells: ReadonlyArray<TableCell>, text: string): TableCell | undefined {
  return cells.find((cell) => cell.type !== "rich_text" && cell.text === text);
}

function numericDataTable(values: ReadonlyArray<string>): string {
  const body = [...values, ...Array.from({ length: Math.max(0, 55 - values.length) }, () => "2")];
  return `| Value |\n| ---: |\n${body.map((value) => `| ${value} |`).join("\n")}`;
}

describe("table numeric safety", () => {
  it("keeps every emitted data_table raw_number finite and JSON-roundtrippable", async () => {
    const values = [
      HUGE_DECIMAL,
      "1e309",
      "-1e309",
      "1e9999",
      "1e-9999",
      MAX_FINITE,
      MIN_SUBNORMAL,
      UNDERFLOW,
      MAX_SAFE_INTEGER,
      ABOVE_SAFE_INTEGER,
      "1",
      "1.0",
      "-0",
      "Infinity",
      "-Infinity",
      "NaN",
    ];
    const result = await convert(numericDataTable(values));
    const table = result.blocks.find((block) => block.type === "data_table");
    if (table?.type !== "data_table") throw new Error("expected data_table");
    const cells = table.rows.slice(1).flat();

    expect(cellByText(cells, HUGE_DECIMAL)).toEqual({ type: "raw_text", text: HUGE_DECIMAL });
    expect(cellByText(cells, "1e309")).toEqual({ type: "raw_text", text: "1e309" });
    expect(cellByText(cells, "-1e309")).toEqual({ type: "raw_text", text: "-1e309" });
    expect(cellByText(cells, "1e9999")).toEqual({ type: "raw_text", text: "1e9999" });
    expect(cellByText(cells, "1e-9999")).toEqual({ type: "raw_text", text: "1e-9999" });
    expect(cellByText(cells, MAX_FINITE)).toEqual({
      type: "raw_number",
      value: Number.MAX_VALUE,
      text: MAX_FINITE,
    });
    expect(cellByText(cells, MIN_SUBNORMAL)).toEqual({
      type: "raw_number",
      value: Number.MIN_VALUE,
      text: MIN_SUBNORMAL,
    });
    expect(cellByText(cells, UNDERFLOW)).toEqual({ type: "raw_text", text: UNDERFLOW });
    expect(cellByText(cells, MAX_SAFE_INTEGER)).toEqual({
      type: "raw_number",
      value: Number.MAX_SAFE_INTEGER,
      text: MAX_SAFE_INTEGER,
    });
    expect(cellByText(cells, ABOVE_SAFE_INTEGER)).toEqual({
      type: "raw_text",
      text: ABOVE_SAFE_INTEGER,
    });
    expect(cellByText(cells, "1")).toEqual({ type: "raw_number", value: 1, text: "1" });
    expect(cellByText(cells, "1.0")).toEqual({ type: "raw_number", value: 1, text: "1.0" });
    expect(cellByText(cells, "-0")).toEqual({ type: "raw_text", text: "-0" });
    expect(cellByText(cells, "Infinity")).toEqual({ type: "raw_text", text: "Infinity" });
    expect(cellByText(cells, "-Infinity")).toEqual({ type: "raw_text", text: "-Infinity" });
    expect(cellByText(cells, "NaN")).toEqual({ type: "raw_text", text: "NaN" });

    for (const cell of cells) {
      if (cell.type === "raw_number") {
        expect(Number.isFinite(cell.value)).toBe(true);
      }
    }
    const serialized = JSON.stringify(result.blocks);
    expect(serialized).not.toContain('"value":null');
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "4 non-finite numeric-looking data_table cells",
        to: "raw_text cells",
      }),
    );
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "4 unsafe numeric-looking data_table cells",
        to: "raw_text cells",
      }),
    );
  });

  it("preserves numeric lexemes in conservative legacy table cells", async () => {
    const values = [HUGE_DECIMAL, "1e309", ABOVE_SAFE_INTEGER, "1", "1.0", "-0", "-Infinity"];
    const markdown = `| Value |\n| ---: |\n${values.map((value) => `| ${value} |`).join("\n")}`;
    const result = await convert(markdown);
    const table = result.blocks.find((block) => block.type === "table");
    if (table?.type !== "table") throw new Error("expected table");
    const cells = table.rows.slice(1).flat();

    expect(cells).toEqual(values.map((text) => ({ type: "raw_text", text })));
    expect(JSON.stringify(result.blocks)).not.toContain('"value":null');
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "6 numeric-looking table cells",
        to: "raw_text cells",
        reason: "Using conservative legacy-table posting shape; exact numeric text preserved",
      }),
    );
  });
});
