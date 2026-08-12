import type { PhrasingContent, Root } from "mdast";
import { describe, expect, it } from "vitest";

import type { Block, RichTextInline } from "../../src/blocks/types.js";
import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

describe("validateBlocks rejects empty rich_text text", () => {
  it("rejects empty styled code in a section, quote, and preformatted run", () => {
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "", style: { code: true } }],
            },
          ],
        },
      ]),
    ).toThrow(/rich_text text empty/u);

    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_quote",
              elements: [{ type: "text", text: "", style: { code: true } }],
            },
          ],
        },
      ]),
    ).toThrow(/rich_text text empty/u);

    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [{ type: "text", text: "" }],
            },
          ],
        },
      ]),
    ).toThrow(/rich_text text empty/u);
  });

  it("still accepts a non-empty code run and the one-space placeholder", () => {
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "x", style: { code: true } }],
            },
          ],
        },
      ]),
    ).not.toThrow();
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_section", elements: [{ type: "text", text: " " }] }],
        },
      ]),
    ).not.toThrow();
  });
});

describe("convert omits empty rich_text text with a degradation", () => {
  it("drops injected empty inline code between real text", async () => {
    const result = await createConverter({
      parser: new StaticParser(
        paragraphRoot(
          { type: "text", value: "before " },
          { type: "inlineCode", value: "" },
          { type: "text", value: "after" },
        ),
      ),
    }).convert("custom");

    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(sectionInlines(result.blocks)).toEqual([
      { type: "text", text: "before ", style: undefined },
      { type: "text", text: "after", style: undefined },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        from: "1 empty rich_text run",
        to: "omit",
        reason: "Slack rejects empty rich_text text; omitted empty runs",
      }),
    );
  });

  it("pads a paragraph that is only empty styled code", async () => {
    const result = await createConverter({
      parser: new StaticParser(paragraphRoot({ type: "inlineCode", value: "" })),
    }).convert("custom");

    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(sectionInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        to: "omit",
      }),
    );
    expect(result.text.length).toBeGreaterThan(0);
  });

  it("omits empty inline code inside a quote without touching blockquote-adapter", async () => {
    const result = await createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "blockquote",
            children: [
              {
                type: "paragraph",
                children: [
                  { type: "text", value: "quoted " },
                  { type: "inlineCode", value: "" },
                ],
              },
            ],
          },
        ],
      }),
    }).convert("custom");

    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    const quote = firstQuoteInlines(result.blocks);
    expect(quote).toEqual([{ type: "text", text: "quoted ", style: undefined }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_quote",
        to: "omit",
      }),
    );
  });

  it("omits empty inline code in a list item", async () => {
    const result = await createConverter({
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
                spread: false,
                checked: null,
                children: [
                  {
                    type: "paragraph",
                    children: [
                      { type: "text", value: "item " },
                      { type: "inlineCode", value: "" },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
    }).convert("custom");

    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_list",
        to: "omit",
      }),
    );
  });

  it("omits []() empty-string text left by invalid empty links", async () => {
    const result = await convert("[]()");
    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(result.degradations.some((d) => d.to === "omit" || d.nodeType === "link")).toBe(true);
  });

  it("keeps non-empty inline code without an omit degradation", async () => {
    const result = await convert("hello `code`");
    validateBlocks(result.blocks);
    expect(sectionInlines(result.blocks)).toEqual([
      { type: "text", text: "hello ", style: undefined },
      { type: "text", text: "code", style: { code: true } },
    ]);
    expect(result.degradations.some((d) => d.to === "omit")).toBe(false);
  });
});

function paragraphRoot(...children: PhrasingContent[]): Root {
  return { type: "root", children: [{ type: "paragraph", children }] };
}

class StaticParser implements MarkdownParser {
  private readonly root: Root;

  constructor(root: Root) {
    this.root = root;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}

function emptyTextRuns(blocks: ReadonlyArray<Block>): RichTextInline[] {
  const empty: RichTextInline[] = [];
  for (const inline of allInlines(blocks)) {
    if (inline.type === "text" && inline.text.length === 0) {
      empty.push(inline);
    }
    if (inline.type === "link" && (inline.text ?? "").length === 0 && inline.url.length === 0) {
      empty.push(inline);
    }
  }
  return empty;
}

function sectionInlines(blocks: ReadonlyArray<Block>): ReadonlyArray<RichTextInline> {
  const rich = blocks.find((block) => block.type === "rich_text");
  if (rich?.type !== "rich_text") {
    throw new Error("expected rich_text");
  }
  const section = rich.elements.find((element) => element.type === "rich_text_section");
  if (section?.type !== "rich_text_section") {
    throw new Error("expected rich_text_section");
  }
  return section.elements;
}

function firstQuoteInlines(blocks: ReadonlyArray<Block>): ReadonlyArray<RichTextInline> {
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

function allInlines(blocks: ReadonlyArray<Block>): RichTextInline[] {
  const out: RichTextInline[] = [];
  const visitBlock = (block: Block): void => {
    switch (block.type) {
      case "rich_text":
        visitRich(block);
        break;
      case "table":
      case "data_table":
        for (const row of block.rows) {
          for (const cell of row) {
            if (cell.type === "rich_text") {
              visitRich(cell);
            }
          }
        }
        break;
      case "container":
        if (block.rich_text_title !== undefined) {
          visitRich(block.rich_text_title);
        }
        for (const child of block.child_blocks) {
          visitBlock(child);
        }
        break;
      case "header":
      case "divider":
      case "section":
      case "image":
      case "context":
      case "markdown":
      case "data_visualization":
        break;
      default: {
        const exhaustive: never = block;
        void exhaustive;
      }
    }
  };
  const visitRich = (block: Extract<Block, { type: "rich_text" }>): void => {
    for (const element of block.elements) {
      switch (element.type) {
        case "rich_text_section":
        case "rich_text_quote":
        case "rich_text_preformatted":
          out.push(...element.elements);
          break;
        case "rich_text_list":
          for (const section of element.elements) {
            out.push(...section.elements);
          }
          break;
        default: {
          const exhaustive: never = element;
          void exhaustive;
        }
      }
    }
  };
  for (const block of blocks) {
    visitBlock(block);
  }
  return out;
}
