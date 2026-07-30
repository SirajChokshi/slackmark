// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MARKDOWN_DELIMITER_SEQUENCE_MAX } from "../src/constants.js";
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

function pairedAttention(pairCount: number): string {
  return "*x* ".repeat(pairCount);
}

function pairedStrikethrough(pairCount: number): string {
  return "~x~ ".repeat(pairCount);
}

function emphasizedLinks(pairCount: number): string {
  return "[*x*](https://e.co) ".repeat(pairCount);
}

function table(columns: number, bodyRows = 0): string {
  const header = Array.from({ length: columns }, () => "h").join("|");
  const delimiter = Array.from({ length: columns }, () => "---").join("|");
  const row = Array.from({ length: columns }, () => "x").join("|");
  return [header, delimiter, ...Array.from({ length: bodyRows }, () => row)].join("\n");
}

describe("Markdown parser complexity", () => {
  it.each([
    ["asterisk/underscore", alternatingAttention],
    ["close-only attention", closeOnlyAttention],
    ["close-only strikethrough", closeOnlyStrikethrough],
  ] as const)("rejects %s above the canonical sequence ceiling", (_name, source) => {
    expect(parseMarkdown(source(MARKDOWN_DELIMITER_SEQUENCE_MAX + 1))).toBeUndefined();
  });

  it.each([
    ["attention", pairedAttention],
    ["strikethrough", pairedStrikethrough],
    ["emphasized links", emphasizedLinks],
  ] as const)("accepts %s at the canonical sequence ceiling", (_name, source) => {
    expect(parseMarkdown(source(MARKDOWN_DELIMITER_SEQUENCE_MAX / 2))).toBeDefined();
    expect(parseMarkdown(source(MARKDOWN_DELIMITER_SEQUENCE_MAX / 2 + 1))).toBeUndefined();
  });

  it("shares one ceiling across attention and strikethrough tokenizers", () => {
    const quarter = MARKDOWN_DELIMITER_SEQUENCE_MAX / 4;
    const atLimit = [pairedAttention(quarter), pairedStrikethrough(quarter)].join("\n\n");
    const overLimit = `${atLimit}\n\n*x*`;

    expect(parseMarkdown(atLimit)).toBeDefined();
    expect(parseMarkdown(overLimit)).toBeUndefined();
  });

  it("accepts ordinary 12k prose and a valid 9k mixed-Unicode document", () => {
    const ordinary = "ordinary prose ".repeat(1_000).slice(0, 12_000);
    const mixedUnicode = "*café 😀 文本 العربية* ".repeat(400).padEnd(9_000, "文");

    expect(ordinary).toHaveLength(12_000);
    expect(mixedUnicode).toHaveLength(9_000);
    expect(parseMarkdown(ordinary)).toBeDefined();
    expect(parseMarkdown(mixedUnicode)).toBeDefined();
  });

  it("bounds high-density Unicode and mixed delimiter documents", () => {
    const pairCount = MARKDOWN_DELIMITER_SEQUENCE_MAX / 2 + 1;

    expect(parseMarkdown("*😀* ".repeat(pairCount))).toBeUndefined();
    expect(parseMarkdown("*a* _b_ ~c~ ".repeat(pairCount))).toBeUndefined();
  });

  it("bounds wide and body-heavy canonical GFM tables", () => {
    expect(parseMarkdown(table(256))).toBeDefined();
    expect(parseMarkdown(table(257))).toBeUndefined();
    expect(parseMarkdown(table(20, 202))).toBeDefined();
    expect(parseMarkdown(table(20, 203))).toBeUndefined();
  });

  it("does not charge literal delimiter or table syntax", () => {
    const dense = alternatingAttention(MARKDOWN_DELIMITER_SEQUENCE_MAX + 100);
    const source = [
      `\`${dense}\``,
      "",
      "```text",
      table(300),
      "```",
      "",
      String.raw`ordinary \*escaped\* \_escaped\_ \~escaped\~ and | literal | text`,
      "",
      "[*linked* and ~linked~](https://example.com)",
      "",
      "| *paired* | ~paired~ |",
      "| --- | --- |",
      "| `a~ a* a_` | ordinary |",
    ].join("\n");

    expect(parseMarkdown(source)).toBeDefined();
  });

  it("preserves exact source in an over-limit visible fallback", () => {
    const source = `😀 ${alternatingAttention(MARKDOWN_DELIMITER_SEQUENCE_MAX + 1)}\r\nliteral`;
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(html).toContain(source);
  });

  it("bounds fallback scaling at larger delimiter-dense sizes", () => {
    renderMarkdown(alternatingAttention(MARKDOWN_DELIMITER_SEQUENCE_MAX + 1));
    const samples = [2_000, 4_000, 8_000].map((size) => renderMarkdown(alternatingAttention(size)));
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 100);
  });

  it("renders a worst-case valid 12k aggregate in bounded chunks", () => {
    const blocks = Array.from({ length: 11 }, () => ({
      type: "markdown" as const,
      text: alternatingAttention(MARKDOWN_DELIMITER_SEQUENCE_MAX),
    }));
    blocks.push({
      type: "markdown",
      text: alternatingAttention(12_000 - 11 * MARKDOWN_DELIMITER_SEQUENCE_MAX),
    });

    const start = performance.now();
    const html = renderToStaticMarkup(<BlockKit data={blocks} />);

    expect(performance.now() - start).toBeLessThan(1_000);
    expect(html).toContain('data-block-type="markdown"');
  });

  it("keeps large unmatched link openers within a bounded linear envelope", () => {
    renderMarkdown("[".repeat(10_000));
    const samples = [100_000, 200_000, 400_000].map((size) => renderMarkdown("[".repeat(size)));
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 50);
  });
});
