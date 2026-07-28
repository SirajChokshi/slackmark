import type { PhrasingContent } from "mdast";
import { toString } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { RemarkMarkdownParser } from "../../src/parsers/remark-markdown-parser.js";

const PARSER = new RemarkMarkdownParser();
const PARSER_OPTIONS = {
  enableFrontmatter: false,
  enableInlineMath: false,
  enableMath: false,
};
const MARKDOWN_PUNCTUATION_RE = /[\\`*_[\]()~]/g;

async function emittedTaskPhrasing(
  source: string,
): Promise<{ readonly markdown: string; readonly phrasing: ReadonlyArray<PhrasingContent> }> {
  const result = await convert(source, { capabilities: "latest" });
  const block = result.blocks[0];
  if (block?.type !== "markdown") {
    throw new Error("expected a markdown task-list block");
  }

  const root = await PARSER.parse(block.text, PARSER_OPTIONS);
  const list = root.children[0];
  const item = list?.type === "list" ? list.children[0] : undefined;
  const paragraph = item?.children[0];
  if (paragraph?.type !== "paragraph") {
    throw new Error("expected a task-list paragraph");
  }
  return { markdown: block.text, phrasing: paragraph.children };
}

function sourceEscape(value: string): string {
  return value.replace(MARKDOWN_PUNCTUATION_RE, "\\$&");
}

describe("task-list markdown keeps mdast text literal", () => {
  it("preserves punctuation and delimiter runs as text when Slack reparses the block", async () => {
    const literals = [
      "*literal*",
      "_literal_",
      "~~literal~~",
      "`literal`",
      "[label](/docs)",
      "\\",
      "***",
      "___",
      "~~~~",
      "`````",
    ];

    for (const literal of literals) {
      const { phrasing } = await emittedTaskPhrasing(`- [ ] ${sourceEscape(literal)}`);

      expect(phrasing.map((node) => node.type)).toEqual(["text"]);
      expect(toString({ type: "paragraph", children: [...phrasing] })).toBe(literal);
    }
  });

  it("keeps real formatting nodes as markup without escaping their delimiters", async () => {
    const source =
      "- [ ] **strong** _emphasis_ ~~delete~~ `` `code` `` [**link**](https://example.com)";
    const { phrasing } = await emittedTaskPhrasing(source);

    expect(phrasing.map((node) => node.type)).toEqual([
      "strong",
      "text",
      "emphasis",
      "text",
      "delete",
      "text",
      "inlineCode",
      "text",
      "link",
    ]);
    expect(phrasing[6]).toMatchObject({ type: "inlineCode", value: "`code`" });
    expect(phrasing[8]).toMatchObject({
      type: "link",
      children: [{ type: "strong", children: [{ type: "text", value: "link" }] }],
    });
  });

  it("keeps literal backslashes from escaping adjacent real emphasis", async () => {
    const { phrasing } = await emittedTaskPhrasing(String.raw`- [ ] \\*literal\\*`);

    expect(phrasing).toMatchObject([
      { type: "text", value: "\\" },
      {
        type: "emphasis",
        children: [{ type: "text", value: "literal\\" }],
      },
    ]);
  });
});
