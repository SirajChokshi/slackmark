// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";
import { parseMarkdown } from "../src/text/markdown-parser.js";

function renderMarkdown(markdown: string): number {
  const start = performance.now();
  renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: markdown }]} />);
  return performance.now() - start;
}

function alternatingAttention(sequenceCount: number): string {
  return Array.from({ length: sequenceCount }, (_value, index) =>
    index % 2 === 0 ? "*" : "_",
  ).join("");
}

function closeOnlyAttention(sequenceCount: number): string {
  return "a* ".repeat(sequenceCount);
}

function closeOnlyStrikethrough(sequenceCount: number): string {
  return "a~ ".repeat(sequenceCount);
}

function pairedAttention(sequenceCount: number): string {
  return "*x* ".repeat(sequenceCount);
}

function pairedStrikethrough(sequenceCount: number): string {
  return "~x~ ".repeat(sequenceCount);
}

function table(columns: number, bodyRows = 0): string {
  const header = Array.from({ length: columns }, () => "h").join("|");
  const delimiter = Array.from({ length: columns }, () => "---").join("|");
  const row = Array.from({ length: columns }, () => "x").join("|");
  return [header, delimiter, ...Array.from({ length: bodyRows }, () => row)].join("\n");
}

describe("Markdown parser complexity", () => {
  it.each([
    ["alternating", alternatingAttention],
    ["close-only attention", closeOnlyAttention],
    ["close-only strikethrough", closeOnlyStrikethrough],
  ] as const)("rejects pathological %s resolver work", (_name, source) => {
    expect(parseMarkdown(source(4_000))).toBeUndefined();
  });

  it.each([
    ["attention", pairedAttention],
    ["strikethrough", pairedStrikethrough],
  ] as const)("accepts large ordinary paired %s documents", (_name, source) => {
    expect(parseMarkdown(source(1_414))).toBeDefined();
    expect(parseMarkdown(source(10_000))).toBeDefined();
  });

  it("shares resolver work across delimiter families and document blocks", () => {
    const attention = closeOnlyAttention(4_000);
    const strikethrough = closeOnlyStrikethrough(4_000);
    const ordinary = [
      pairedAttention(4_000),
      "_x_ ".repeat(4_000),
      pairedStrikethrough(4_000),
    ].join("\n\n");

    expect(parseMarkdown(ordinary)).toBeDefined();
    expect(parseMarkdown([attention, strikethrough].join("\n\n"))).toBeUndefined();
  });

  it("bounds wide and body-heavy canonical GFM tables", () => {
    expect(parseMarkdown(table(256))).toBeDefined();
    expect(parseMarkdown(table(257))).toBeUndefined();
    expect(parseMarkdown(table(20, 200))).toBeDefined();
    expect(parseMarkdown(table(20, 202))).toBeDefined();
    expect(parseMarkdown(table(20, 203))).toBeUndefined();
  });

  it("does not charge literal table or attention syntax", () => {
    const source = [
      "`" + alternatingAttention(4_000) + "`",
      "",
      "```text",
      table(300),
      "```",
      "",
      String.raw`ordinary *emphasis*, ~strike~, \*escaped\*, \_escaped\_, \~escaped\~, and | literal | text`,
      "",
      "[*linked* and ~linked~](https://example.com)",
      "",
      "| *paired* | ~paired~ |",
      "| --- | --- |",
      "| `a~ a* a_` | ordinary |",
    ].join("\n");

    expect(parseMarkdown(source)).toBeDefined();
  });

  it("renders source-preserving fallbacks for over-limit input", () => {
    const source = closeOnlyAttention(2_001);
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(html).toContain(source);
  });

  it.each([
    ["close-only attention", closeOnlyAttention],
    ["close-only strikethrough", closeOnlyStrikethrough],
  ] as const)("caps %s operations at every larger input size", (_name, source) => {
    for (const size of [2_000, 4_000, 8_000]) {
      expect(parseMarkdown(source(size))).toBeUndefined();
    }
  });

  it.each([
    ["alternating attention", alternatingAttention],
    ["wide table", table],
  ] as const)("bounds %s scaling before resolver work", (_name, source) => {
    renderMarkdown(source(1_000));
    const samples = [2_000, 4_000, 8_000].map((size) => renderMarkdown(source(size)));
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 100);
  });

  it("keeps large unmatched link openers within a bounded linear envelope", () => {
    renderMarkdown("[".repeat(10_000));
    const samples = [100_000, 200_000, 400_000].map((size) => renderMarkdown("[".repeat(size)));
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 50);
  });
});
