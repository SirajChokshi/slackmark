import type { PhrasingContent } from "mdast";
import { toString } from "mdast-util-to-string";
import { assert, describe, expect, it } from "vitest";

import { emittedTaskList } from "../helpers/emitted-task-list.js";

const MARKDOWN_PUNCTUATION_RE = /[\\`*_[\]()~]/g;

async function emittedTaskPhrasing(source: string): Promise<ReadonlyArray<PhrasingContent>> {
  const list = await emittedTaskList(source);
  const item = list.children[0];
  const paragraph = item?.children[0];
  assert(paragraph?.type === "paragraph", "expected a task-list paragraph");
  return paragraph.children;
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
      const phrasing = await emittedTaskPhrasing(`- [ ] ${sourceEscape(literal)}`);

      expect(phrasing.map((node) => node.type)).toEqual(["text"]);
      expect(toString({ type: "paragraph", children: [...phrasing] })).toBe(literal);
    }
  });

  it("keeps real formatting nodes as markup without escaping their delimiters", async () => {
    const source =
      "- [ ] **strong** _emphasis_ ~~delete~~ `` `code` `` [**link**](https://example.com)";
    const phrasing = await emittedTaskPhrasing(source);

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
    const phrasing = await emittedTaskPhrasing(String.raw`- [ ] \\*literal\\*`);

    expect(phrasing).toMatchObject([
      { type: "text", value: "\\" },
      {
        type: "emphasis",
        children: [{ type: "text", value: "literal\\" }],
      },
    ]);
  });
});
