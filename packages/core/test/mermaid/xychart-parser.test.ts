import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MermaidXyChartParser } from "../../src/mermaid/mermaid-xychart-parser.js";

describe("MermaidXyChartParser", () => {
  const parser = new MermaidXyChartParser();
  const stalledRange = `1${"0".repeat(307)}`;

  it("parses categories, bar, and line series", () => {
    const src = `xychart-beta
title "Sales"
x-axis ["Q1", "Q2", "Q3", "Q4"]
y-axis "Revenue" 0 --> 100
bar [10, 20, 30, 40]
line [5, 15, 25, 35]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe("xychart-beta");
    if (result.value.kind !== "xychart-beta") return;
    expect(result.value.title).toBe("Sales");
    expect(result.value.categories).toEqual(["Q1", "Q2", "Q3", "Q4"]);
    expect(result.value.yLabel).toBe("Revenue");
    expect(result.value.bars).toEqual([[10, 20, 30, 40]]);
    expect(result.value.lines).toEqual([[5, 15, 25, 35]]);
  });

  it("parses x-axis numeric range", () => {
    const src = `xychart-beta
x-axis 1 --> 3
bar [1, 2, 3]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    if (result.value.kind !== "xychart-beta") return;
    expect(result.value.categories).toEqual(["1", "2", "3"]);
  });

  it("parses Mermaid's documented quoted and unquoted category grammar", () => {
    const src = `xychart-beta
x-axis [ Jan , "Feb Mar", 2024, Q-1, R_2, A.B, C&D, E+F, G=H, I*J, #K, "A\\nB", "<script>alert(1)</script>" ]
bar [1]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    if (result.value.kind !== "xychart-beta") return;
    expect(result.value.categories).toEqual([
      "Jan",
      "Feb Mar",
      "2024",
      "Q-1",
      "R_2",
      "A.B",
      "C&D",
      "E+F",
      "G=H",
      "I*J",
      "#K",
      "A\\nB",
      "<script>alert(1)</script>",
    ]);
  });

  it.each([
    ["empty quoted labels", '["", Jan]', ["", "Jan"]],
    ["duplicate mixed labels", '[Jan, "Jan"]', ["Jan", "Jan"]],
    [
      "long labels",
      '[abcdefghijklmnopqrstA, "abcdefghijklmnopqrstB"]',
      ["abcdefghijklmnopqrstA", "abcdefghijklmnopqrstB"],
    ],
    [
      "Unicode grapheme labels",
      '["xxxxxxxxx👨‍👩‍👧‍👦A", "xxxxxxxxx👨‍👩‍👧‍👦B"]',
      ["xxxxxxxxx👨‍👩‍👧‍👦A", "xxxxxxxxx👨‍👩‍👧‍👦B"],
    ],
  ])("preserves Mermaid-valid %s for adapter validation", (_case, xAxis, categories) => {
    const result = parser.parse(`xychart-beta
x-axis ${xAxis}
bar [1, 2]
`);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "xychart-beta") return;
    expect(result.value.categories).toEqual(categories);
  });

  it.each([
    ["unquoted internal whitespace", "x-axis [New York, Feb]"],
    ["unsupported punctuation", "x-axis [Q:1, R/2]"],
    ["escaped quote", String.raw`x-axis ["A\"B", C]`],
    ["missing closing bracket", "x-axis [Jan, Feb"],
    ["double comma", "x-axis [Jan,,Feb]"],
    ["trailing comma", "x-axis [Jan, Feb,]"],
    ["extra closing bracket", "x-axis [Jan, Feb]]"],
    ["unquoted injection-like text", "x-axis [safe, <script>alert(1)</script>]"],
  ])("rejects %s in category lists", (_case, xAxis) => {
    const result = parser.parse(`xychart-beta
${xAxis}
bar [1]
`);
    expect(result.ok).toBe(false);
  });

  it("rejects hostile x-axis ranges above chart point cap", () => {
    const src = `xychart-beta
x-axis 1 --> 1000000
bar [1]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("points");
  });

  it.each([
    `x-axis ${stalledRange} --> ${stalledRange}`,
    "x-axis 9007199254740991 --> 9007199254740994",
  ])("rejects unsafe numeric range %s", (xAxis) => {
    const result = parser.parse(`xychart-beta
${xAxis}
bar [1, 2, 3, 4]
`);

    expect(result.ok).toBe(false);
  });

  it("terminates a late-stalling range under a child-process watchdog", () => {
    const testDirectory = dirname(fileURLToPath(import.meta.url));
    const child = spawnSync(
      resolve(testDirectory, "../../node_modules/.bin/unrun"),
      [resolve(testDirectory, "xychart-watchdog.fixture.ts")],
      { encoding: "utf8", timeout: 2_000 },
    );

    expect(child.error).toBeUndefined();
    expect(child.status).toBe(0);
  });

  it("rejects non-finite bar and line series", () => {
    const value = "9".repeat(309);

    expect(parser.parse(`xychart-beta\nx-axis [A]\nbar [${value}]\n`).ok).toBe(false);
    expect(parser.parse(`xychart-beta\nx-axis [A]\nline [${value}]\n`).ok).toBe(false);
  });

  it("rejects JSON-mutating bar and line series values", () => {
    expect(parser.parse(`xychart-beta\nx-axis [A]\nbar [-0]\n`).ok).toBe(false);
    expect(parser.parse(`xychart-beta\nx-axis [A]\nline [-0]\n`).ok).toBe(false);
    expect(parser.parse(`xychart-beta\nx-axis [A]\nbar [9007199254740993]\n`).ok).toBe(false);
  });

  it("allows negative bar values and trailing-zero decimals", () => {
    const src = `xychart-beta
x-axis ["a", "b"]
bar [-1, 2.50]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    if (result.value.kind !== "xychart-beta") return;
    expect(result.value.bars[0]).toEqual([-1, 2.5]);
  });

  it("accepts sub-1e-6 series values whose JS ToString is scientific notation", () => {
    const result = parser.parse(`xychart-beta
x-axis [A]
bar [0.0000001]
line [0.00000001]
`);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "xychart-beta") return;
    expect(result.value.bars[0]).toEqual([1e-7]);
    expect(result.value.lines[0]).toEqual([1e-8]);
  });

  it("strips comments", () => {
    const src = `xychart-beta
%% comment
x-axis ["a"]
bar [1]
`;
    expect(parser.parse(src).ok).toBe(true);
  });
});
