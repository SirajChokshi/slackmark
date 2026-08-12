import type { PhrasingContent, Root, RootContent, Table } from "mdast";
import { describe, expect, it } from "vitest";

import type { Candidate, NodeAdapter } from "../../src/adapters/node-adapter.js";
import type { Block, RichTextInline } from "../../src/blocks/types.js";
import type { ConversionContext } from "../../src/budget/conversion-context.js";
import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

const OMIT_REASON = "Empty rich_text text runs omitted";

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

  it("still accepts a non-empty code run, one-space placeholder, newline, and zero", () => {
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
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "\n" }] }],
        },
      ]),
    ).not.toThrow();
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "0" }] }],
        },
      ]),
    ).not.toThrow();
  });

  it("still accepts empty link text when the URL is non-empty", () => {
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "link", url: "https://example.com", text: "" }],
            },
          ],
        },
      ]),
    ).not.toThrow();
  });

  it("still rejects null table column_settings", () => {
    expect(() =>
      validateBlocks([
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "value" }]],
          column_settings: [null],
        },
      ]),
    ).toThrow(/column_settings\[0\].*expected object/u);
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
    assertJsonWireStable(result.blocks, result.text);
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
        reason: OMIT_REASON,
      }),
    );
  });

  it("pads a paragraph that is only empty styled code", async () => {
    const result = await createConverter({
      parser: new StaticParser(paragraphRoot({ type: "inlineCode", value: "" })),
    }).convert("custom");

    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(sectionInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        to: "omit",
        reason: OMIT_REASON,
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
        reason: OMIT_REASON,
      }),
    );
  });

  it("pads a quote that is only empty styled code", async () => {
    const result = await createConverter({
      parser: new StaticParser({
        type: "root",
        children: [
          {
            type: "blockquote",
            children: [
              {
                type: "paragraph",
                children: [{ type: "inlineCode", value: "" }],
              },
            ],
          },
        ],
      }),
    }).convert("custom");

    validateBlocks(result.blocks);
    expect(firstQuoteInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_quote",
        to: "omit",
        reason: OMIT_REASON,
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
        reason: OMIT_REASON,
      }),
    );
  });

  it("omits []() empty-string text left by invalid empty links", async () => {
    const result = await convert("[]()");
    validateBlocks(result.blocks);
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    expect(sectionInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });

  it("keeps [](https://example.com) as a link without an omit degradation", async () => {
    const result = await convert("[](https://example.com)");
    validateBlocks(result.blocks);
    expect(sectionInlines(result.blocks)).toEqual([
      {
        type: "link",
        url: "https://example.com",
        text: "https://example.com",
        style: undefined,
      },
    ]);
    expect(result.degradations.some((d) => d.to === "omit")).toBe(false);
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

  it("does not omit-degrade an empty code fence that already has a placeholder", async () => {
    const result = await convert("```\n```");
    validateBlocks(result.blocks);
    const rich = result.blocks.find((block) => block.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") {
      throw new Error("expected rich_text");
    }
    expect(rich.elements).toEqual([
      {
        type: "rich_text_preformatted",
        elements: [{ type: "text", text: " " }],
        border: 0,
        language: undefined,
      },
    ]);
    expect(result.degradations.some((d) => d.to === "omit")).toBe(false);
  });

  it("omits empty styled code in a table rich_text cell and keeps column_settings", async () => {
    const result = await createConverter({
      parser: new StaticParser(tableRootWithEmptyCodeCell()),
    }).convert("custom");

    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);
    const table = result.blocks.find((block) => block.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") {
      throw new Error("expected table");
    }
    expect(table.column_settings).toBeUndefined();
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    const cell = table.rows[1]?.[1];
    expect(cell?.type).toBe("rich_text");
    if (cell?.type !== "rich_text") {
      throw new Error("expected rich_text cell");
    }
    expect(cell.elements).toEqual([
      { type: "rich_text_section", elements: [{ type: "text", text: " " }] },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });

  it("omits empty styled code in a data_table rich_text cell", async () => {
    const result = await createConverter({
      adapters: [
        new FixedBlockAdapter({
          type: "data_table",
          caption: "Data",
          rows: [
            [{ type: "raw_text", text: "Head" }],
            [
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [
                      { type: "text", text: "val" },
                      { type: "text", text: "", style: { code: true } },
                    ],
                  },
                ],
              },
            ],
          ],
        }),
      ],
    }).convert("item");

    validateBlocks(result.blocks);
    const table = result.blocks.find((block) => block.type === "data_table");
    expect(table?.type).toBe("data_table");
    if (table?.type !== "data_table") {
      throw new Error("expected data_table");
    }
    expect(emptyTextRuns(result.blocks)).toEqual([]);
    const cell = table.rows[1]?.[0];
    expect(cell?.type).toBe("rich_text");
    if (cell?.type !== "rich_text") {
      throw new Error("expected rich_text cell");
    }
    expect(cell.elements).toEqual([
      {
        type: "rich_text_section",
        elements: [{ type: "text", text: "val" }],
      },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });

  it("omits empty title and child runs inside a container", async () => {
    const result = await createConverter({
      adapters: [
        new FixedBlockAdapter({
          type: "container",
          rich_text_title: {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "", style: { code: true } }],
              },
            ],
          },
          child_blocks: [
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "text", text: "body " },
                    { type: "text", text: "" },
                  ],
                },
              ],
            },
          ],
        }),
      ],
    }).convert("item");

    validateBlocks(result.blocks);
    const container = result.blocks.find((block) => block.type === "container");
    expect(container?.type).toBe("container");
    if (container?.type !== "container") {
      throw new Error("expected container");
    }
    expect(container.rich_text_title?.elements).toEqual([
      { type: "rich_text_section", elements: [{ type: "text", text: " " }] },
    ]);
    const child = container.child_blocks[0];
    expect(child?.type).toBe("rich_text");
    if (child?.type !== "rich_text") {
      throw new Error("expected rich_text child");
    }
    expect(child.elements).toEqual([
      {
        type: "rich_text_section",
        elements: [{ type: "text", text: "body " }],
      },
    ]);
    expect(result.degradations.filter((d) => d.to === "omit")).toHaveLength(2);
  });

  it("walks nested and cyclic containers with empty text without throwing", async () => {
    const cyclicChildren: Block[] = [];
    const cyclic = unsafeContainer(cyclicChildren);
    cyclicChildren.push(
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [{ type: "text", text: "", style: { code: true } }],
          },
        ],
      },
      cyclic,
    );

    const nested = unsafeContainer([
      unsafeContainer([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [{ type: "text", text: "", style: { code: true } }],
            },
          ],
        },
      ]),
    ]);

    const cyclicResult = await createConverter({
      adapters: [new FixedBlockAdapter(cyclic)],
    }).convert("item");
    const nestedResult = await createConverter({
      adapters: [new FixedBlockAdapter(nested)],
    }).convert("item");

    expect(cyclicResult.degradations.some((d) => d.reason.includes("cycle"))).toBe(true);
    expect(nestedResult.blocks.length).toBeGreaterThan(0);
    expect(emptyTextRuns(nestedResult.blocks)).toEqual([]);
    expect(nestedResult.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_preformatted",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });

  it("leaves empty link text with a non-empty URL alone", async () => {
    const result = await createConverter({
      adapters: [
        new FixedBlockAdapter({
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "link", url: "https://example.com", text: "" }],
            },
          ],
        }),
      ],
    }).convert("item");

    validateBlocks(result.blocks);
    expect(sectionInlines(result.blocks)).toEqual([
      { type: "link", url: "https://example.com", text: "" },
    ]);
    expect(result.degradations.some((d) => d.to === "omit")).toBe(false);
  });

  it("pads an already-empty section with a flagged placeholder", async () => {
    const result = await createConverter({
      adapters: [
        new FixedBlockAdapter({
          type: "rich_text",
          elements: [{ type: "rich_text_section", elements: [] }],
        }),
      ],
    }).convert("item");

    validateBlocks(result.blocks);
    expect(sectionInlines(result.blocks)).toEqual([{ type: "text", text: " " }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_section",
        from: "empty rich_text element",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });

  it("omits empty styled code in a preformatted run from a custom adapter", async () => {
    const result = await createConverter({
      adapters: [
        new FixedBlockAdapter({
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [{ type: "text", text: "", style: { code: true } }],
            },
          ],
        }),
      ],
    }).convert("item");

    validateBlocks(result.blocks);
    const rich = result.blocks.find((block) => block.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") {
      throw new Error("expected rich_text");
    }
    expect(rich.elements).toEqual([
      {
        type: "rich_text_preformatted",
        elements: [{ type: "text", text: " " }],
      },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "rich_text_preformatted",
        to: "omit",
        reason: OMIT_REASON,
      }),
    );
  });
});

function paragraphRoot(...children: PhrasingContent[]): Root {
  return { type: "root", children: [{ type: "paragraph", children }] };
}

function tableRootWithEmptyCodeCell(): Root {
  const table: Table = {
    type: "table",
    align: [null, null],
    children: [
      {
        type: "tableRow",
        children: [
          { type: "tableCell", children: [{ type: "text", value: "A" }] },
          { type: "tableCell", children: [{ type: "text", value: "B" }] },
        ],
      },
      {
        type: "tableRow",
        children: [
          { type: "tableCell", children: [{ type: "text", value: "x" }] },
          { type: "tableCell", children: [{ type: "inlineCode", value: "" }] },
        ],
      },
    ],
  };
  return { type: "root", children: [table] };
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

class FixedBlockAdapter implements NodeAdapter {
  private readonly block: Block;

  constructor(block: Block) {
    this.block = block;
  }

  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(_node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    return [
      {
        budget: { blocks: 1 },
        emit: (): ReadonlyArray<Block> => [this.block],
      },
    ];
  }
}

function unsafeContainer(children: ReadonlyArray<Block>): Block {
  return {
    type: "container",
    child_blocks: children,
  } as unknown as Block;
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
