import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

const IMAGE_URL = "https://example.com/diagram.png";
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

describe("task-list block structure", () => {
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
