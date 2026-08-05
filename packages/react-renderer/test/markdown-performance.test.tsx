// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MARKDOWN_DELIMITER_SEQUENCE_MAX,
  MARKDOWN_STRUCTURE_DEPTH_MAX,
} from "../src/constants.js";
import { BlockKit } from "../src/index.js";
import { MarkdownDocumentView } from "../src/text/MarkdownAst.js";
import { parseMarkdown } from "../src/text/markdown-parser.js";

function renderMarkdown(markdown: string): number {
  const start = performance.now();
  renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: markdown }]} />);
  return performance.now() - start;
}

function paired(marker: "*" | "_" | "~", pairCount: number): string {
  return `${marker}x${marker} `.repeat(pairCount);
}

function mixed(pairSetCount: number): string {
  return "*x* _x_ ~x~ ".repeat(pairSetCount);
}

function nestedEmphasizedLinks(linkCount: number): string {
  return "**_[x](https://e.test)_** ".repeat(linkCount);
}

function nestedBlockquotes(depth: number): string {
  return `${"> ".repeat(depth)}visible`;
}

function nestedLists(depth: number): string {
  return `${"- ".repeat(depth)}visible`;
}

function mixedQuoteList(depth: number): string {
  return `${Array.from({ length: depth }, (_value, index) => (index % 2 === 0 ? "> " : "- ")).join(
    "",
  )}visible`;
}

function mixedListQuote(depth: number): string {
  return `${Array.from({ length: depth }, (_value, index) => (index % 2 === 0 ? "- " : "> ")).join(
    "",
  )}visible`;
}

const STRUCTURAL_SOURCES = [
  ["blockquotes", nestedBlockquotes],
  ["lists", nestedLists],
  ["quote/list containers", mixedQuoteList],
  ["list/quote containers", mixedListQuote],
] as const;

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

function table(columns: number, bodyRows = 0): string {
  const header = Array.from({ length: columns }, () => "h").join("|");
  const delimiter = Array.from({ length: columns }, () => "---").join("|");
  const row = Array.from({ length: columns }, () => "x").join("|");
  return [header, delimiter, ...Array.from({ length: bodyRows }, () => row)].join("\n");
}

function recoveredAutolink(pairCount: number): string {
  return `${"&#91;closed] ".repeat(pairCount)}label](https://live.example)`;
}

function angleWrappedLinkCorpus(groupCount: number): string {
  const group =
    "<[label](https://e.test)> <[](javascript:alert(1))> <&#91;blocked](https://blocked.test)> ";
  return `\uFEFF${group.repeat(groupCount)}`;
}

describe("Markdown parser complexity", () => {
  it.each([
    ["asterisk attention", "*"],
    ["underscore attention", "_"],
    ["GFM strikethrough", "~"],
  ] as const)("bounds canonical %s sequence tokens before resolution", (_name, marker) => {
    expect(parseMarkdown(paired(marker, MARKDOWN_DELIMITER_SEQUENCE_MAX / 2))).toBeDefined();
    expect(parseMarkdown(paired(marker, MARKDOWN_DELIMITER_SEQUENCE_MAX / 2 + 1))).toBeUndefined();
  });

  it.each([
    ["alternating attention", alternatingAttention],
    ["close-only attention", closeOnlyAttention],
    ["close-only strikethrough", closeOnlyStrikethrough],
  ] as const)("rejects %s above the canonical sequence ceiling", (_name, source) => {
    expect(parseMarkdown(source(MARKDOWN_DELIMITER_SEQUENCE_MAX + 1))).toBeUndefined();
  });

  it("shares the sequence ceiling across mixed marker families", () => {
    expect(parseMarkdown(mixed(170))).toBeDefined();
    expect(parseMarkdown(mixed(171))).toBeUndefined();
  });

  it("bounds nested emphasized-link event slices before resolver work", () => {
    expect(parseMarkdown(nestedEmphasizedLinks(256))).toBeDefined();
    expect(parseMarkdown(nestedEmphasizedLinks(257))).toBeUndefined();
  });

  it.each(STRUCTURAL_SOURCES)(
    "shares the canonical structure ceiling across deeply nested %s",
    (_name, source) => {
      expect(parseMarkdown(source(MARKDOWN_STRUCTURE_DEPTH_MAX))).toBeDefined();
      expect(parseMarkdown(source(MARKDOWN_STRUCTURE_DEPTH_MAX + 1))).toBeUndefined();
    },
  );

  it("does not charge shallow siblings or literal structural markers", () => {
    const shallowQuotes = Array.from({ length: 500 }, () => "> visible").join("\n\n");
    const shallowLists = Array.from({ length: 500 }, () => "- visible").join("\n\n");
    expect(parseMarkdown(shallowQuotes)).toBeDefined();
    expect(parseMarkdown(shallowLists)).toBeDefined();

    const literalMarkers = `\`\`\`text\n${mixedQuoteList(
      MARKDOWN_STRUCTURE_DEPTH_MAX + 1,
    )}\n\`\`\``;
    expect(parseMarkdown(literalMarkers)).toBeDefined();
  });

  it("accepts ordinary 12k prose and a valid 9k mixed-Unicode document", () => {
    const ordinary = "ordinary prose ".repeat(1_000).slice(0, MARKDOWN_CUMULATIVE_MAX_CHARS);
    const mixedUnicode = "*café 😀 文本 العربية* ".repeat(400).padEnd(9_000, "文");

    expect(ordinary).toHaveLength(MARKDOWN_CUMULATIVE_MAX_CHARS);
    expect(mixedUnicode).toHaveLength(9_000);
    expect(parseMarkdown(ordinary)).toBeDefined();
    expect(parseMarkdown(mixedUnicode)).toBeDefined();
  });

  it("bounds high-density Unicode and mixed delimiter documents", () => {
    const pairCount = MARKDOWN_DELIMITER_SEQUENCE_MAX / 2 + 1;

    expect(parseMarkdown("*😀* ".repeat(pairCount))).toBeUndefined();
    expect(parseMarkdown("*a* _b_ ~c~ ".repeat(pairCount))).toBeUndefined();
  });

  it("rejects source beyond Slack's cumulative markdown limit before parsing", () => {
    expect(parseMarkdown("[".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS + 1))).toBeUndefined();
  });

  it("accepts delimiter-heavy aggregate rendering within a valid Slack payload", () => {
    const text = paired("*", 50);
    const data = Array.from({ length: 50 }, () => ({ type: "markdown" as const, text }));
    const html = renderToStaticMarkup(<BlockKit data={data} />);

    expect(data.reduce((total, block) => total + block.text.length, 0)).toBe(10_000);
    expect(html.match(/<em\b/g)).toHaveLength(2_500);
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

  it.each([
    ["without a BOM", ""],
    ["with a leading BOM", "\uFEFF"],
  ])("renders an exact visible fallback %s", (_name, prefix) => {
    const source = `${prefix}😀 ${alternatingAttention(
      MARKDOWN_DELIMITER_SEQUENCE_MAX + 1,
    )}\r\nliteral`;
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(html).toContain(source);
    expect(html).not.toContain("<strong");
  });

  it("bounds fallback scaling at larger delimiter-dense sizes", () => {
    renderMarkdown(alternatingAttention(MARKDOWN_DELIMITER_SEQUENCE_MAX + 1));
    const samples = [2_000, 4_000, 8_000].map((size) => renderMarkdown(alternatingAttention(size)));
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 100);
  });

  it("keeps repeated protected-bracket recovery live and linear", () => {
    const smallSource = `\uFEFF${recoveredAutolink(200)}`;
    const largeSource = `\uFEFF${recoveredAutolink(800)}`;
    expect(largeSource.length).toBeLessThan(MARKDOWN_CUMULATIVE_MAX_CHARS);
    const smallRoot = parseMarkdown(smallSource);
    const largeRoot = parseMarkdown(largeSource);
    if (smallRoot === undefined || largeRoot === undefined) {
      throw new Error("Expected protected-bracket growth fixtures to parse");
    }
    expect(
      renderToStaticMarkup(<MarkdownDocumentView root={smallRoot} source={smallSource} />),
    ).toContain('href="https://live.example"');
    expect(
      renderToStaticMarkup(<MarkdownDocumentView root={largeRoot} source={largeSource} />),
    ).toContain('href="https://live.example"');

    const renderBatch = (root: typeof smallRoot, source: string): number => {
      const start = performance.now();
      for (let repetition = 0; repetition < 6; repetition += 1) {
        renderToStaticMarkup(<MarkdownDocumentView root={root} source={source} />);
      }
      return performance.now() - start;
    };
    const smallest = renderBatch(smallRoot, smallSource);
    const largest = renderBatch(largeRoot, largeSource);

    expect(largest).toBeLessThan(smallest * 8);
  });

  it("keeps mixed angle-wrapped link rendering live and linear", () => {
    const smallSource = angleWrappedLinkCorpus(25);
    const largeSource = angleWrappedLinkCorpus(100);
    expect(largeSource.length).toBeLessThan(MARKDOWN_CUMULATIVE_MAX_CHARS);
    const smallRoot = parseMarkdown(smallSource);
    const largeRoot = parseMarkdown(largeSource);
    if (smallRoot === undefined || largeRoot === undefined) {
      throw new Error("Expected angle-wrapped link growth fixtures to parse");
    }

    const smallHtml = renderToStaticMarkup(
      <MarkdownDocumentView root={smallRoot} source={smallSource} />,
    );
    const largeHtml = renderToStaticMarkup(
      <MarkdownDocumentView root={largeRoot} source={largeSource} />,
    );
    expect(smallHtml.match(/href="https:\/\/e\.test"/g)).toHaveLength(25);
    expect(largeHtml.match(/href="https:\/\/e\.test"/g)).toHaveLength(100);
    expect(largeHtml).not.toContain('href="javascript:');
    expect(largeHtml).not.toContain('href="https://blocked.test"');
    expect(largeHtml).toContain("javascript:alert(1)");

    const renderBatch = (root: typeof smallRoot, source: string): number => {
      const start = performance.now();
      for (let repetition = 0; repetition < 6; repetition += 1) {
        renderToStaticMarkup(<MarkdownDocumentView root={root} source={source} />);
      }
      return performance.now() - start;
    };
    const smallest = renderBatch(smallRoot, smallSource);
    const largest = renderBatch(largeRoot, largeSource);

    expect(largest).toBeLessThan(smallest * 8);
  });

  it.each(STRUCTURAL_SOURCES)("bounds deeply nested %s fallback growth", (_name, source) => {
    renderMarkdown(source(MARKDOWN_STRUCTURE_DEPTH_MAX + 1));
    const renderBatch = (depth: number): number => {
      const markdown = source(depth);
      const start = performance.now();
      for (let repetition = 0; repetition < 6; repetition += 1) {
        renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: markdown }]} />);
      }
      return performance.now() - start;
    };
    const smallest = renderBatch(1_000);
    const largest = renderBatch(4_000);

    expect(largest).toBeLessThan(smallest * 8);
  });

  it("short-circuits oversized link-heavy source linearly", () => {
    const samples = [100_000, 200_000, 400_000].map((size) => {
      const start = performance.now();
      expect(parseMarkdown("[".repeat(size))).toBeUndefined();
      return performance.now() - start;
    });
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 20);
  });
});
