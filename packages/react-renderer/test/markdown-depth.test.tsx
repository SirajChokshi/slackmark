// @vitest-environment node

import type { BlockContent, PhrasingContent, Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";
import { MarkdownDocumentView } from "../src/text/MarkdownAst.js";

const DEEP_NESTING = 2_000;

describe("Markdown renderer depth", () => {
  it("server-renders deeply nested valid blockquotes without overflowing", () => {
    const markdown = `${"> ".repeat(DEEP_NESTING)}x`;

    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: markdown }]} />);

    expect(html).toContain("x");
  });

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
