// @vitest-environment node

import type { BlockContent, PhrasingContent, Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MARKDOWN_STRUCTURE_DEPTH_MAX } from "../src/constants.js";
import { BlockKit } from "../src/index.js";
import { MarkdownDocumentView } from "../src/text/MarkdownAst.js";

const DEEP_NESTING = 2_000;

function nestedBlockquoteSource(depth: number): string {
  return `${"> ".repeat(depth)}visible`;
}

function nestedListSource(depth: number): string {
  return `${"- ".repeat(depth)}visible`;
}

function mixedQuoteListSource(depth: number): string {
  return `${Array.from({ length: depth }, (_value, index) => (index % 2 === 0 ? "> " : "- ")).join(
    "",
  )}visible`;
}

function mixedListQuoteSource(depth: number): string {
  return `${Array.from({ length: depth }, (_value, index) => (index % 2 === 0 ? "- " : "> ")).join(
    "",
  )}visible`;
}

const DEEP_STRUCTURAL_SOURCES = [
  ["blockquotes", nestedBlockquoteSource],
  ["lists", nestedListSource],
  ["quote/list containers", mixedQuoteListSource],
  ["list/quote containers", mixedListQuoteSource],
] as const;

describe("Markdown renderer depth", () => {
  it.each(DEEP_STRUCTURAL_SOURCES)(
    "server-renders deeply nested valid %s without overflowing",
    (_name, source) => {
      const markdown = source(DEEP_NESTING);

      const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: markdown }]} />);

      expect(html).toContain("visible");
    },
  );

  it.each(DEEP_STRUCTURAL_SOURCES)(
    "server-renders over-budget %s as a deterministic inert fallback",
    (_name, source) => {
      const markdown = source(MARKDOWN_STRUCTURE_DEPTH_MAX + 1);
      const first = renderToStaticMarkup(
        <BlockKit data={[{ type: "markdown", text: markdown }]} />,
      );
      const second = renderToStaticMarkup(
        <BlockKit data={[{ type: "markdown", text: markdown }]} />,
      );

      expect(first).toBe(second);
      expect(first).toContain("visible");
      expect(first).not.toMatch(/<(?:blockquote|ol|ul)\b/);
    },
  );

  it.each([
    ["blockquote", nestedBlockquotes],
    ["list", nestedLists],
    ["phrasing", nestedPhrasing],
  ] as const)("bounds recursively nestable %s mdast structures", (_name, rootFactory) => {
    const html = renderToStaticMarkup(
      <MarkdownDocumentView root={rootFactory(DEEP_NESTING)} source="" />,
    );

    expect(html).toContain("visible");
    expect(html).toContain("data-markdown-depth-fallback");
  });
});

function nestedBlockquotes(depth: number): Root {
  let node: BlockContent = paragraph();
  for (let index = 0; index < depth; index += 1) {
    node = { type: "blockquote", children: [node] };
  }
  return { type: "root", children: [node] };
}

function nestedLists(depth: number): Root {
  let node: BlockContent = paragraph();
  for (let index = 0; index < depth; index += 1) {
    node = {
      type: "list",
      children: [{ type: "listItem", children: [node] }],
    };
  }
  return { type: "root", children: [node] };
}

function nestedPhrasing(depth: number): Root {
  let node: PhrasingContent = { type: "text", value: "visible" };
  for (let index = 0; index < depth; index += 1) {
    const variant = index % 4;
    node =
      variant === 0
        ? { type: "emphasis", children: [node] }
        : variant === 1
          ? { type: "strong", children: [node] }
          : variant === 2
            ? { type: "delete", children: [node] }
            : { type: "link", url: "https://example.com", children: [node] };
  }
  return { type: "root", children: [{ type: "paragraph", children: [node] }] };
}

function paragraph(): BlockContent {
  return {
    type: "paragraph",
    children: [{ type: "text", value: "visible" }],
  };
}
