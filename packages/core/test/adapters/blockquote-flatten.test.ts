import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

function quoteInlines(blocks: Awaited<ReturnType<typeof convert>>["blocks"]) {
  const rich = blocks.find((block) => block.type === "rich_text");
  if (rich?.type !== "rich_text") {
    throw new Error("expected rich_text");
  }
  const quote = rich.elements.find((element) => element.type === "rich_text_quote");
  if (quote?.type !== "rich_text_quote") {
    throw new Error("expected rich_text_quote");
  }
  return quote.elements;
}

function quoteText(blocks: Awaited<ReturnType<typeof convert>>["blocks"]): string {
  return quoteInlines(blocks)
    .map((element) => (element.type === "text" ? element.text : ""))
    .join("");
}

describe("blockquote nested flatten", () => {
  it("flattens a quoted list to bullet lines and flags text degradation", async () => {
    const result = await convert("> - alpha\n> - bravo");
    validateBlocks(result.blocks);

    expect(quoteText(result.blocks)).toBe("• alpha\n• bravo");
    expect(result.degradations).toEqual([
      {
        nodeType: "blockquote",
        from: "list",
        to: "text",
        reason: "Nested block inside blockquote flattened",
        path: "root[0]",
      },
    ]);
  });

  it("does not leave a trailing newline after the last quoted list item", async () => {
    const result = await convert("> - only");
    validateBlocks(result.blocks);

    expect(quoteText(result.blocks)).toBe("• only");
  });

  it("separates a quoted list from the following paragraph with one newline", async () => {
    const result = await convert("> - item\n>\n> after");
    validateBlocks(result.blocks);

    expect(quoteText(result.blocks)).toBe("• item\nafter");
  });

  it("keeps fenced code inside a quote as styled text", async () => {
    const result = await convert("> ```\n> const x = 1;\n> ```");
    validateBlocks(result.blocks);

    expect(quoteInlines(result.blocks)).toContainEqual({
      type: "text",
      text: "const x = 1;",
      style: { code: true },
    });
    expect(result.degradations).toContainEqual({
      nodeType: "blockquote",
      from: "code",
      to: "text",
      reason: "Nested code inside blockquote flattened to text",
      path: "root[0]",
    });
  });

  it("still styles a GitHub admonition first line", async () => {
    const result = await convert("> [!WARNING]\n> Watch out");
    validateBlocks(result.blocks);

    const first = quoteInlines(result.blocks)[0];
    expect(first).toMatchObject({
      type: "text",
      text: "⚠️Warning\n",
      style: { bold: true },
    });
    expect(quoteText(result.blocks)).toContain("Watch out");
  });

  it("resolves a footnote reference inside a quoted paragraph", async () => {
    const result = await convert("> see[^a]\n\n[^a]: body");
    validateBlocks(result.blocks);

    expect(quoteText(result.blocks)).toContain("[1]");
    expect(quoteText(result.blocks)).not.toContain("[^a]");
    expect(result.text).toContain("[1] body");
  });

  it("uses the space placeholder when an injected quote list is empty", async () => {
    const converter = createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "blockquote",
            children: [
              {
                type: "list",
                ordered: false,
                start: null,
                spread: false,
                children: [],
              },
            ],
          },
        ],
      }),
    });

    const result = await converter.convert("custom");
    validateBlocks(result.blocks);

    expect(quoteInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(JSON.stringify(result.blocks)).not.toMatch(/"text":""/u);
    expect(result.degradations).toContainEqual({
      nodeType: "blockquote",
      from: "list",
      to: "text",
      reason: "Nested block inside blockquote flattened",
      path: "root[0]",
    });
  });

  it("does not append an empty text node after a paragraph plus empty list", async () => {
    const converter = createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "blockquote",
            children: [
              {
                type: "paragraph",
                children: [{ type: "text", value: "lead" }],
              },
              {
                type: "list",
                ordered: false,
                start: null,
                spread: false,
                children: [],
              },
            ],
          },
        ],
      }),
    });

    const result = await converter.convert("custom");
    validateBlocks(result.blocks);

    expect(quoteText(result.blocks)).toBe("lead");
    expect(
      quoteInlines(result.blocks).some((element) => element.type === "text" && element.text === ""),
    ).toBe(false);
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
