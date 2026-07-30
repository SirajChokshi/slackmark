// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";
import { MARKDOWN_CUMULATIVE_MAX_CHARS } from "../src/constants.js";
import { parseMarkdown } from "../src/text/markdown-parser.js";

const DELIMITER_SEQUENCE_MAX = 1_024;

function paired(marker: "*" | "_" | "~", pairCount: number): string {
  return `${marker}x${marker} `.repeat(pairCount);
}

function mixed(pairSetCount: number): string {
  return "*x* _x_ ~x~ ".repeat(pairSetCount);
}

function nestedEmphasizedLinks(linkCount: number): string {
  return "**_[x](https://e.test)_** ".repeat(linkCount);
}

function alternatingAttention(sequenceCount: number): string {
  return Array.from({ length: sequenceCount }, (_value, index) =>
    index % 2 === 0 ? "*" : "_",
  ).join("");
}

function table(columns: number, bodyRows = 0): string {
  const header = Array.from({ length: columns }, () => "h").join("|");
  const delimiter = Array.from({ length: columns }, () => "---").join("|");
  const row = Array.from({ length: columns }, () => "x").join("|");
  return [header, delimiter, ...Array.from({ length: bodyRows }, () => row)].join("\n");
}

describe("Markdown parser complexity", () => {
  it.each([
    ["asterisk attention", "*"],
    ["underscore attention", "_"],
    ["GFM strikethrough", "~"],
  ] as const)("bounds canonical %s sequence tokens before resolution", (_name, marker) => {
    expect(parseMarkdown(paired(marker, DELIMITER_SEQUENCE_MAX / 2))).toBeDefined();
    expect(parseMarkdown(paired(marker, DELIMITER_SEQUENCE_MAX / 2 + 1))).toBeUndefined();
  });

  it("shares the canonical sequence ceiling across mixed marker families", () => {
    expect(parseMarkdown(mixed(170))).toBeDefined();
    expect(parseMarkdown(mixed(171))).toBeUndefined();
  });

  it("bounds nested emphasized-link event slices before resolver work", () => {
    expect(parseMarkdown(nestedEmphasizedLinks(256))).toBeDefined();
    expect(parseMarkdown(nestedEmphasizedLinks(257))).toBeUndefined();
  });

  it("accepts ordinary and mixed-Unicode documents through Slack's limit", () => {
    const ordinary = [
      "# Release notes",
      "",
      "😀 العربية עברית 中文 café ".repeat(300),
      "",
      "*bold* _emphasis_ ~strike~ [link](https://example.com)",
    ].join("\r\n");

    expect(ordinary.length).toBeLessThan(MARKDOWN_CUMULATIVE_MAX_CHARS);
    expect(parseMarkdown(ordinary)).toBeDefined();
    expect(parseMarkdown("x".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS))).toBeDefined();
  });

  it("rejects source beyond Slack's cumulative markdown limit before parsing", () => {
    expect(parseMarkdown("[".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS + 1))).toBeUndefined();
  });

  it("accepts delimiter-heavy aggregate rendering within a valid Slack payload", () => {
    const text = paired("*", 50);
    const data = Array.from({ length: 50 }, () => ({ type: "markdown" as const, text }));
    const html = renderToStaticMarkup(<BlockKit data={data} />);

    expect(data.reduce((total, block) => total + block.text.length, 0)).toBe(10_000);
    expect(html.match(/<strong\b/g)).toHaveLength(2_500);
  });

  it("bounds wide and body-heavy canonical GFM tables", () => {
    expect(parseMarkdown(table(256))).toBeDefined();
    expect(parseMarkdown(table(257))).toBeUndefined();
    expect(parseMarkdown(table(20, 202))).toBeDefined();
    expect(parseMarkdown(table(20, 203))).toBeUndefined();
  });

  it("does not charge literal delimiter or table syntax", () => {
    const source = [
      "`" + alternatingAttention(4_000) + "`",
      "",
      "```text",
      table(300),
      "```",
      "",
      String.raw`ordinary *emphasis*, ~strike~, \*escaped\*, \_escaped\_, and \~escaped\~`,
      "",
      "[*linked* and ~linked~](https://example.com)",
      "",
      "| *paired* | ~paired~ |",
      "| --- | --- |",
      "| `a~ a* a_` | ordinary |",
    ].join("\n");

    expect(source.length).toBeLessThan(MARKDOWN_CUMULATIVE_MAX_CHARS);
    expect(parseMarkdown(source)).toBeDefined();
  });

  it("renders an exact visible fallback for over-limit delimiter density", () => {
    const source = `prefix ${paired("*", DELIMITER_SEQUENCE_MAX / 2 + 1)} suffix`;
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(html).toContain(source);
    expect(html).toContain('aria-label="Slack Block Kit preview"');
    expect(html).not.toContain("<strong");
  });
});
