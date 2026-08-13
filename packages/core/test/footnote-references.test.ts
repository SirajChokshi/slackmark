import type { PhrasingContent, Root } from "mdast";
import { describe, expect, it } from "vitest";

import { convert, createConverter, type MarkdownParser, type ParserOptions } from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

function contextNotes(blocks: Awaited<ReturnType<typeof convert>>["blocks"]): string[] {
  const notes: string[] = [];
  for (const block of blocks) {
    if (block.type !== "context") continue;
    for (const el of block.elements) {
      if (el.type === "mrkdwn") notes.push(el.text);
    }
  }
  return notes;
}

// GitHub renders footnotes referenced from other footnote bodies: the nested
// reference gets a marker and its definition joins the footnote list.

describe("footnote references inside footnote definitions", () => {
  it("uses resolved footnote numbers in task notification text", async () => {
    const result = await convert("- [ ] task[^alpha]\n\n[^alpha]: note");
    const task = result.blocks.find((block) => block.type === "markdown");

    expect(task).toMatchObject({ type: "markdown", text: "- [ ] task[1]" });
    expect(result.text).toContain("- [ ] task[1]");
    expect(result.text).not.toContain("[^alpha]");
  });

  it("uses the shared resolved number in table Markdown fallback", async () => {
    const result = await convert("| Item |\n| --- |\n| value[^alpha] |\n\n[^alpha]: note", {
      capabilities: "2025-02",
    });
    const table = result.blocks.find((block) => block.type === "markdown");

    expect(table).toMatchObject({
      type: "markdown",
      text: "| Item |\n| --- |\n| value[1] |",
    });
    expect(result.text).toContain("value[1]");
    expect(result.text).not.toContain("[^alpha]");
  });

  it("keeps resolved footnote numbers in native table cells", async () => {
    const result = await convert("| Item |\n| --- |\n| value[^alpha] |\n\n[^alpha]: note");
    validateBlocks(result.blocks);
    const table = result.blocks.find((block) => block.type === "table");

    expect(table).toBeDefined();
    expect(JSON.stringify(table)).toContain("[1]");
    expect(JSON.stringify(table)).not.toContain("[^");
    expect(result.text).toContain("value[1]");
    expect(result.text).toContain("[1] note");
  });

  it("keeps unresolved footnote-reference syntax in generated Markdown", async () => {
    const result = await convert("- [ ] unresolved[^missing]");
    const task = result.blocks.find((block) => block.type === "markdown");

    expect(task).toMatchObject({
      type: "markdown",
      text: "- [ ] unresolved[^missing]",
    });
    expect(result.text).toContain("[^missing]");
  });

  it("renders a footnote referenced only from another footnote body", async () => {
    const md = "top[^a]\n\n[^a]: body a with [^b]\n\n[^b]: body b";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("body a"))).toBe(true);
    expect(notes.some((n) => n.includes("body b"))).toBe(true);
    // The nested reference carries its marker in the body text.
    expect(notes.find((n) => n.includes("body a"))).toContain("[2]");
  });

  it("survives footnote cycles without dropping content", async () => {
    const md = "x[^a]\n\n[^a]: to b [^b]\n\n[^b]: back to a [^a]";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("to b"))).toBe(true);
    expect(notes.some((n) => n.includes("back to a"))).toBe(true);
    expect(notes.find((n) => n.includes("to b"))).toContain("[2]");
    expect(notes.find((n) => n.includes("back to a"))).toContain("[1]");
  });

  it("keeps self-reference markers in the body", async () => {
    const md = "x[^a]\n\n[^a]: sees itself [^a] here";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes[0]).toContain("[1] sees itself [1] here");
  });

  it("still drops definitions never referenced from rendered content", async () => {
    const md = "top[^a]\n\n[^a]: body a\n\n[^b]: never referenced";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("body a"))).toBe(true);
    expect(notes.some((n) => n.includes("never referenced"))).toBe(false);
  });

  it("numbers deep chains in discovery order", async () => {
    const md = "start[^one]\n\n[^one]: first [^two]\n\n[^two]: second [^three]\n\n[^three]: third";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes[0]).toContain("[1] first [2]");
    expect(notes[1]).toContain("[2] second [3]");
    expect(notes[2]).toContain("[3] third");
  });

  it("discovers a late footnote after more than 4,096 canonical nodes", async () => {
    const markdown = `- [ ] ${"*x* ".repeat(2_100)}late[^note]\n\n[^note]: found`;

    expect(markdown.length).toBeLessThan(12_000);
    const result = await convert(markdown);
    const task = result.blocks.find((block) => block.type === "markdown");

    expect(task).toMatchObject({ type: "markdown" });
    expect(task?.type === "markdown" ? task.text : "").toContain("late[1]");
    expect(contextNotes(result.blocks).join("\n")).toContain("found");
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ details: expect.objectContaining({ stage: "discovery" }) }),
    );
  });

  it("uses source fallback instead of partial semantics for an oversized injected AST", async () => {
    const children: PhrasingContent[] = Array.from({ length: 5_000 }, () => ({
      type: "text",
      value: "injected",
    }));
    const converter = createConverter({
      parser: new StaticParser({
        type: "root",
        children: [{ type: "paragraph", children }],
      }),
    });

    const result = await converter.convert("source survives");

    expect(result.blocks).toEqual([{ type: "markdown", text: "source survives" }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "document",
        from: "parsed AST",
        to: "markdown",
        details: expect.objectContaining({
          code: "semantic_ast_budget_exceeded",
          stage: "discovery",
        }),
      }),
    );
  });

  it("normalizes identifiers from a custom parser before resolving footnotes", async () => {
    const converter = createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "paragraph",
            children: [
              {
                type: "footnoteReference",
                identifier: "Alpha\t Note",
                label: "Alpha Note",
              },
            ],
          },
          {
            type: "footnoteDefinition",
            identifier: "alpha note",
            label: "alpha note",
            children: [
              {
                type: "paragraph",
                children: [
                  { type: "text", value: "normalized body " },
                  {
                    type: "footnoteReference",
                    identifier: "missing-id",
                    label: "Original Missing",
                  },
                ],
              },
            ],
          },
        ],
      }),
    });

    const result = await converter.convert("custom");

    expect(JSON.stringify(result.blocks)).toContain("[1]");
    expect(contextNotes(result.blocks).join("\n")).toContain("normalized body [^Original Missing]");
  });

  it("labels a preserved unresolved blockquote footnote as text, not omitted", async () => {
    const converter = createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "list",
            ordered: false,
            start: null,
            spread: false,
            children: [
              {
                type: "listItem",
                checked: false,
                spread: false,
                children: [
                  {
                    type: "paragraph",
                    children: [{ type: "text", value: "task" }],
                  },
                  {
                    type: "blockquote",
                    children: [
                      {
                        type: "paragraph",
                        children: [
                          {
                            type: "footnoteReference",
                            identifier: "normalized-id",
                            label: "Original Label",
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
    });

    const result = await converter.convert("custom", { capabilities: "conservative" });

    expect(JSON.stringify(result.blocks)).toContain("[^Original Label]");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "blockquote",
        from: "blockquote",
        to: "text",
      }),
    );
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ from: "blockquote", to: "omitted" }),
    );
  });
});

describe("footnote references in headings", () => {
  it("keeps resolved footnote numbers in header text", async () => {
    const result = await convert("# Title[^a]\n\n[^a]: note");
    validateBlocks(result.blocks);
    const header = result.blocks.find((block) => block.type === "header");

    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[1]" },
      level: 1,
    });
    expect(result.text.split("\n")[0]).toBe("Title[1]");
    expect(result.text).not.toContain("[^a]");
    expect(result.degradations.filter((d) => d.nodeType === "heading")).toEqual([]);
    expect(contextNotes(result.blocks).join("\n")).toContain("[1] note");
  });

  it("keeps unresolved footnote-reference syntax in heading headers", async () => {
    const result = await convert("# Title[^missing]");
    validateBlocks(result.blocks);
    const header = result.blocks.find((block) => block.type === "header");

    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[^missing]" },
      level: 1,
    });
    expect(result.text).toContain("[^missing]");
  });

  it("keeps footnote markers when a heading already degrades to rich_text", async () => {
    const result = await convert("# **Title**[^a]\n\n[^a]: note");
    validateBlocks(result.blocks);
    expect(result.blocks.some((block) => block.type === "header")).toBe(false);
    const rich = result.blocks.find((block) => block.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const text = section.elements
      .filter((el) => el.type === "text")
      .map((el) => el.text)
      .join("");
    expect(text).toBe("Title[1]");
  });

  it("does not double-emit sibling heading footnote markers", async () => {
    const result = await convert("# Title[^a][^b]\n\n[^a]: a\n\n[^b]: b");
    validateBlocks(result.blocks);
    const header = result.blocks.find((block) => block.type === "header");

    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[1][2]" },
      level: 1,
    });
    expect(result.text.split("\n")[0]).toBe("Title[1][2]");
  });

  it("keeps heading footnote markers in the following data_table caption", async () => {
    const body = Array.from({ length: 50 }, (_, index) => `| r${String(index)} | v |`).join("\n");
    const result = await convert(`# Title[^a]\n\n| h | x |\n| --- | --- |\n${body}\n\n[^a]: note`);
    validateBlocks(result.blocks);
    const header = result.blocks.find((block) => block.type === "header");
    const table = result.blocks.find((block) => block.type === "data_table");

    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[1]" },
      level: 1,
    });
    expect(table?.type).toBe("data_table");
    if (table?.type !== "data_table") throw new Error("expected data_table");
    expect(table.caption).toBe("Title[1]");
  });

  it("keeps heading footnote markers in mermaid titles copied from the preceding heading", async () => {
    const result = await convert(`# Title[^a]

\`\`\`mermaid
pie
"A" : 1
\`\`\`

[^a]: note`);
    validateBlocks(result.blocks);
    const header = result.blocks.find((block) => block.type === "header");
    const chart = result.blocks.find((block) => block.type === "data_visualization");

    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[1]" },
      level: 1,
    });
    expect(chart?.type).toBe("data_visualization");
    if (chart?.type !== "data_visualization") throw new Error("expected data_visualization");
    expect(chart.title).toBe("Title[1]");
    expect(result.text.startsWith("Title[1]\nTitle[1]\n")).toBe(true);
  });

  it("keeps nested heading footnote markers in mermaid titles", async () => {
    const result = await convert(`# **Title[^a]**

\`\`\`mermaid
pie
"A" : 1
\`\`\`

[^a]: note`);
    validateBlocks(result.blocks);
    const chart = result.blocks.find((block) => block.type === "data_visualization");
    expect(chart?.type).toBe("data_visualization");
    if (chart?.type !== "data_visualization") throw new Error("expected data_visualization");
    expect(chart.title).toBe("Title[1]");
  });
});

class StaticParser implements MarkdownParser {
  private readonly root: Root;

  constructor(root: Root) {
    this.root = root;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}
