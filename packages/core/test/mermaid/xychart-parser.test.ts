import { describe, expect, it } from "vitest";

import { MermaidXyChartParser } from "../../src/mermaid/mermaid-xychart-parser.js";

describe("MermaidXyChartParser", () => {
  const parser = new MermaidXyChartParser();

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
    expect(result.value.yMin).toBe(0);
    expect(result.value.yMax).toBe(100);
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

  it("allows negative bar values", () => {
    const src = `xychart-beta
x-axis ["a", "b"]
bar [-1, 2.5]
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    if (result.value.kind !== "xychart-beta") return;
    expect(result.value.bars[0]).toEqual([-1, 2.5]);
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
