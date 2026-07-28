import type { List } from "mdast";
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { RemarkMarkdownParser } from "../../src/parsers/remark-markdown-parser.js";

const IMAGE_URL = "https://example.com/diagram.png";
const PARSER = new RemarkMarkdownParser();
const PARSER_OPTIONS = {
  enableFrontmatter: false,
  enableInlineMath: false,
  enableMath: false,
};
const COMPLEX_TASKS = `- [ ] unchecked lead

  second paragraph with ![diagram](${IMAGE_URL})

  > quoted text

  \`\`\`ts
  const fenced = true;
  \`\`\`

      const indented = true;

  ---

  - nested bullet
    1. nested ordered
- [x] checked lead

  checked tail`;

const FIRST_BLOCK_CASES = [
  {
    name: "a backtick-fenced code block",
    block: "```ts\nconst fenced = true;\n```",
    expected: { type: "code", lang: "ts", value: "const fenced = true;" },
  },
  {
    name: "a tilde-fenced code block",
    block: "~~~js\nconst fenced = true;\n~~~",
    expected: { type: "code", lang: "js", value: "const fenced = true;" },
  },
  {
    name: "a blockquote",
    block: "> quoted",
    expected: { type: "blockquote" },
  },
  {
    name: "a table",
    block: "| h |\n| --- |\n| cell |",
    expected: { type: "table" },
  },
  {
    name: "a nested list",
    block: "- nested",
    expected: { type: "list", ordered: false },
  },
  {
    name: "indented code",
    block: "    const indented = true;",
    expected: { type: "code", value: "const indented = true;" },
  },
] as const;

function indentSourceBlock(block: string, pad: string): string {
  return block
    .split("\n")
    .map((line) => `${pad}${line}`)
    .join("\n");
}

async function emittedTaskList(source: string): Promise<List> {
  const result = await convert(source, { capabilities: "latest" });
  const block = result.blocks[0];
  if (block?.type !== "markdown") {
    throw new Error("expected a markdown task-list block");
  }
  const root = await PARSER.parse(block.text, PARSER_OPTIONS);
  expect(root.children.map((child) => child.type)).toEqual(["list"]);
  const list = root.children[0];
  if (list?.type !== "list") {
    throw new Error("expected emitted markdown to reparse as one list");
  }
  return list;
}

describe("task-list block structure", () => {
  it.each(FIRST_BLOCK_CASES)(
    "keeps $name attached when a mixed task list item starts with that block",
    async ({ block, expected }) => {
      const source = `- [x] checked\n- [ ] unchecked\n-\n${indentSourceBlock(block, "  ")}`;
      const list = await emittedTaskList(source);

      expect(list.children.map((item) => item.checked)).toEqual([true, false, null]);
      expect(list.children[2]?.children).toHaveLength(1);
      expect(list.children[2]?.children[0]).toMatchObject(expected);
    },
  );

  it("uses the ordered marker width for a first-block continuation", async () => {
    const source = `8. [ ] unchecked
9. [x] checked
10.
    > quoted`;
    const list = await emittedTaskList(source);

    expect(list).toMatchObject({ ordered: true, start: 8 });
    expect(list.children.map((item) => item.checked)).toEqual([false, true, null]);
    expect(list.children[2]?.children).toMatchObject([{ type: "blockquote" }]);
  });

  it("keeps representable child blocks inside the markdown task item", async () => {
    const result = await convert(COMPLEX_TASKS, { capabilities: "latest" });

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: `- [ ] unchecked lead

  second paragraph with ![diagram](${IMAGE_URL})

  > quoted text

  \`\`\`ts
  const fenced = true;
  \`\`\`

  \`\`\`
  const indented = true;
  \`\`\`

  ---

  - nested bullet

    1. nested ordered
- [x] checked lead

  checked tail`,
      },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "image",
        from: IMAGE_URL,
        to: "link",
        reason: "Slack renders images in a markdown block as link text",
        path: "root[0]",
      },
    ]);

    const list = await emittedTaskList(COMPLEX_TASKS);
    expect(list.children[0]?.children.map((child) => child.type)).toEqual([
      "paragraph",
      "paragraph",
      "blockquote",
      "code",
      "code",
      "thematicBreak",
      "list",
    ]);
    expect(list.children[1]?.children.map((child) => child.type)).toEqual([
      "paragraph",
      "paragraph",
    ]);
  });

  it("uses a readable structured fallback with accurate degradations", async () => {
    const result = await convert(COMPLEX_TASKS, { capabilities: "conservative" });

    expect(result.blocks[0]).toMatchObject({
      type: "rich_text",
      elements: expect.arrayContaining([
        expect.objectContaining({ type: "rich_text_list", style: "ordered", indent: 2 }),
      ]),
    });
    expect(result.blocks).toContainEqual({
      type: "image",
      image_url: IMAGE_URL,
      alt_text: "diagram",
    });
    expect(result.degradations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nodeType: "list",
          from: "markdown.task_list",
          to: "rich_text_list.unicode_checkbox",
          reason: "markdownBlock capability unavailable",
        }),
        expect.objectContaining({
          nodeType: "listItem",
          from: "paragraph",
          to: "inline_text",
        }),
        expect.objectContaining({
          nodeType: "listItem",
          from: "blockquote",
          to: "text",
        }),
        expect.objectContaining({
          nodeType: "listItem",
          from: "code",
          to: "text",
        }),
        expect.objectContaining({
          nodeType: "listItem",
          from: "thematicBreak",
          to: "omitted",
        }),
      ]),
    );
  });

  it("accounts for preserved structure in the cumulative markdown limit", async () => {
    const atLimit = await convert(`- [ ] ${"a".repeat(11_994)}`, {
      capabilities: "latest",
    });
    const overLimit = await convert(`- [ ] ${"a".repeat(11_995)}`, {
      capabilities: "latest",
    });

    expect(atLimit.blocks).toEqual([{ type: "markdown", text: `- [ ] ${"a".repeat(11_994)}` }]);
    expect(overLimit.blocks[0]?.type).toBe("rich_text");
    expect(overLimit.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "list",
        from: "markdown.task_list",
        to: "rich_text_list.unicode_checkbox",
        reason: "Markdown 12k cumulative character budget exhausted",
      }),
    );
  });
});
