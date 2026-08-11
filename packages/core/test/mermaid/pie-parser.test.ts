import { describe, expect, it } from "vitest";

import { MermaidPieParser } from "../../src/mermaid/mermaid-pie-parser.js";

describe("MermaidPieParser", () => {
  const parser = new MermaidPieParser();

  it("parses title and quoted entries", () => {
    const src = `pie showData title Pets
"Dogs" : 386
"Cats" : 85.5
"Rats" : 15
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe("pie");
    if (result.value.kind !== "pie") return;
    expect(result.value.title).toBe("Pets");
    expect(result.value.segments).toEqual([
      { label: "Dogs", value: 386 },
      { label: "Cats", value: 85.5 },
      { label: "Rats", value: 15 },
    ]);
  });

  it("ignores %% comments", () => {
    const src = `pie
%% ignored
"A" : 1
`;
    const result = parser.parse(src);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    if (result.value.kind !== "pie") return;
    expect(result.value.segments).toHaveLength(1);
  });

  it("rejects non-positive values", () => {
    const result = parser.parse(`pie\n"A" : 0\n`);
    expect(result.ok).toBe(false);
  });

  it("rejects negative values", () => {
    const result = parser.parse(`pie\n"A" : -3\n`);
    expect(result.ok).toBe(false);
  });

  it("rejects decimal tokens outside the finite JSON number range", () => {
    const result = parser.parse(`pie\n"A" : ${"9".repeat(309)}\n`);

    expect(result.ok).toBe(false);
  });

  it("rejects integer tokens that lose precision in IEEE-754", () => {
    expect(parser.parse(`pie\n"A" : 9007199254740993\n`).ok).toBe(false);
  });

  it("accepts trailing-zero decimals that are the same JSON number", () => {
    const result = parser.parse(`pie\n"A" : 1.0\n`);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "pie") return;
    expect(result.value.segments).toEqual([{ label: "A", value: 1 }]);
  });

  it("accepts sub-1e-6 decimals whose JS ToString is scientific notation", () => {
    const result = parser.parse(`pie\n"A" : 0.0000001\n`);
    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "pie") return;
    expect(result.value.segments).toEqual([{ label: "A", value: 1e-7 }]);
  });

  it("rejects non-pie headers", () => {
    expect(parser.parse("flowchart TD").ok).toBe(false);
  });
});
