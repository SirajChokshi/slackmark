import type { Root, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";

import type { Candidate, NodeAdapter } from "../src/adapters/node-adapter.js";
import type { Block } from "../src/blocks/types.js";
import type { ConversionContext } from "../src/budget/conversion-context.js";
import { CAPABILITY_PRESETS, convert, convertToMessages, createConverter } from "../src/index.js";
import type {
  CapabilityPresetName,
  ConversionResult,
  MarkdownParser,
  ParserOptions,
} from "../src/index.js";

import { assertOutboundPostable } from "./support/postability-oracle.js";

const HUGE_DECIMAL = "9".repeat(309);

interface EmittedShapeCase {
  readonly name: string;
  readonly markdown: string;
  readonly expected: Block["type"];
  readonly capabilities?: CapabilityPresetName;
}

interface MutationCase {
  readonly name: string;
  readonly blocks: ReadonlyArray<unknown>;
  readonly expected: RegExp;
}

const EMITTED_SHAPES: ReadonlyArray<EmittedShapeCase> = [
  { name: "rich text", markdown: "hello", expected: "rich_text" },
  { name: "header", markdown: "# Header", expected: "header" },
  { name: "divider", markdown: "---", expected: "divider" },
  { name: "section fallback", markdown: "<div>body</div>", expected: "section" },
  {
    name: "image",
    markdown: "![diagram](https://example.com/diagram.png)",
    expected: "image",
  },
  {
    name: "context footnote",
    markdown: "note[^1]\n\n[^1]: body",
    expected: "context",
  },
  {
    name: "markdown fallback",
    markdown: "| A |\n| --- |\n| x |",
    expected: "markdown",
    capabilities: "2025-02",
  },
  {
    name: "legacy table",
    markdown: "| A | B |\n| --- | ---: |\n| x | 1 |",
    expected: "table",
  },
  {
    name: "data table",
    markdown: numericTable(50),
    expected: "data_table",
  },
  {
    name: "data visualization",
    markdown: '```mermaid\npie title Share\n"A" : 1\n"B" : 2\n```',
    expected: "data_visualization",
  },
  {
    name: "container",
    markdown: "<details><summary>Title</summary>Body</details>",
    expected: "container",
  },
];

const MUTATIONS: ReadonlyArray<MutationCase> = [
  {
    name: "0.6.4 null column setting",
    blocks: [
      {
        type: "table",
        rows: [[{ type: "raw_text", text: "x" }]],
        column_settings: [null],
      },
    ],
    expected: /column_settings\[0\].*object/u,
  },
  {
    name: "legacy raw number",
    blocks: [{ type: "table", rows: [[{ type: "raw_number", value: 1, text: "1" }]] }],
    expected: /legacy table output cannot contain raw_number/u,
  },
  {
    name: "non-finite data table number",
    blocks: [
      {
        type: "data_table",
        caption: "x",
        rows: [
          [{ type: "raw_text", text: "H" }],
          [{ type: "raw_number", value: Number.POSITIVE_INFINITY, text: "1e999" }],
        ],
      },
    ],
    expected: /non-finite/u,
  },
  {
    name: "JSON-null data table number",
    blocks: [
      {
        type: "data_table",
        caption: "x",
        rows: [
          [{ type: "raw_text", text: "H" }],
          [{ type: "raw_number", value: null, text: "1e999" }],
        ],
      },
    ],
    expected: /finite number/u,
  },
  {
    name: "empty raw text",
    blocks: [{ type: "table", rows: [[{ type: "raw_text", text: "" }]] }],
    expected: /must not be empty/u,
  },
  {
    name: "empty raw number text",
    blocks: [
      {
        type: "data_table",
        caption: "x",
        rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_number", value: 1, text: "" }]],
      },
    ],
    expected: /must not be empty/u,
  },
  {
    name: "invalid rich link",
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [{ type: "link", url: "javascript:alert(1)", text: "x" }],
          },
        ],
      },
    ],
    expected: /must use http, https, or mailto/u,
  },
  {
    name: "invalid image URL",
    blocks: [{ type: "image", image_url: "/relative.png", alt_text: "x" }],
    expected: /parseable URL/u,
  },
  {
    name: "illegal container child",
    blocks: [
      {
        type: "container",
        child_blocks: [
          {
            type: "data_table",
            caption: "x",
            rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_text", text: "v" }]],
          },
        ],
      },
    ],
    expected: /not legal inside a container/u,
  },
  {
    name: "51 blocks",
    blocks: Array.from({ length: 51 }, () => ({ type: "divider" })),
    expected: /blocks exceed 50/u,
  },
  {
    name: "legacy table character overflow",
    blocks: [{ type: "table", rows: [[{ type: "raw_text", text: "x".repeat(10_001) }]] }],
    expected: /table characters exceed 10000/u,
  },
  {
    name: "data table character overflow",
    blocks: [
      {
        type: "data_table",
        caption: "x",
        rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_text", text: "x".repeat(20_000) }]],
      },
    ],
    expected: /data_table characters exceed 20000/u,
  },
  {
    name: "markdown character overflow",
    blocks: [{ type: "markdown", text: "x".repeat(12_001) }],
    expected: /markdown characters exceed 12000/u,
  },
  {
    name: "chart count overflow",
    blocks: Array.from({ length: 3 }, (_, index) => pieChart(`Chart ${String(index)}`)),
    expected: /charts exceed 2/u,
  },
  {
    name: "unknown cell property",
    blocks: [
      {
        type: "table",
        rows: [[{ type: "raw_text", text: "x", value: 1 }]],
      },
    ],
    expected: /value.*not an allowed property/u,
  },
  {
    name: "long block ID",
    blocks: [{ type: "divider", block_id: "x".repeat(256) }],
    expected: /at most 255 characters/u,
  },
  {
    name: "too many column settings",
    blocks: [
      {
        type: "table",
        rows: [[{ type: "raw_text", text: "x" }]],
        column_settings: Array.from({ length: 21 }, () => ({})),
      },
    ],
    expected: /settings exceed 20/u,
  },
  {
    name: "non-finite pie value",
    blocks: [
      {
        type: "data_visualization",
        title: "x",
        chart: {
          type: "pie",
          segments: [{ label: "x", value: Number.POSITIVE_INFINITY }],
        },
      },
    ],
    expected: /non-finite/u,
  },
  {
    name: "non-finite xychart point",
    blocks: [
      {
        type: "data_visualization",
        title: "x",
        chart: {
          type: "bar",
          series: [
            {
              name: "Series",
              data: [{ label: "x", value: Number.POSITIVE_INFINITY }],
            },
          ],
          axis_config: { categories: ["x"] },
        },
      },
    ],
    expected: /non-finite/u,
  },
];

describe("independent outbound postability oracle", () => {
  it.each(EMITTED_SHAPES)("accepts emitted $name", async ({ markdown, expected, capabilities }) => {
    const result = await convert(
      markdown,
      capabilities === undefined ? undefined : { capabilities },
    );

    expect(result.blocks.some((block) => block.type === expected)).toBe(true);
    assertResult(result);
  });

  it.each(Object.keys(CAPABILITY_PRESETS) as CapabilityPresetName[])(
    "accepts the complete boundary corpus under %s",
    async (capabilities) => {
      const result = await convert(boundaryCorpus(), { capabilities });

      expect(() => assertResult(result)).not.toThrow();
    },
  );

  it.each(MUTATIONS)("rejects $name", ({ blocks, expected }) => {
    expect(() => assertOutboundPostable(blocks, "fallback")).toThrow(expected);
  });

  it("accepts exact table, column, and split boundaries", async () => {
    const atTableLimit = await convert(`| H |\n| --- |\n| ${"x".repeat(9_999)} |`);
    const twentyColumns = await convert(twentyColumnTable());
    const ragged = await convert("| A | B |\n| --- | ---: |\n| x |\n| y |  |");
    const split = await convertToMessages(
      Array.from({ length: 60 }, (_, index) => `## H${String(index)}\n\nP${String(index)}`).join(
        "\n\n",
      ),
      { overflow: "split" },
    );

    expect(() => assertResult(atTableLimit)).not.toThrow();
    expect(() => assertResult(twentyColumns)).not.toThrow();
    expect(() => assertResult(ragged)).not.toThrow();
    for (const message of split.messages) {
      expect(() => assertOutboundPostable(message.blocks, message.text)).not.toThrow();
    }
  });

  it("fails closed to source for malformed known table ASTs", async () => {
    const cases: ReadonlyArray<RootContent> = [
      { type: "table", align: [], children: [] },
      {
        type: "table",
        align: [],
        children: [{ type: "tableRow", children: [] }],
      },
    ];

    for (const node of cases) {
      const converter = createConverter({ parser: fixedParser(node) });
      const result = await converter.convert("original source");

      assertResult(result);
      expect(result.blocks).toContainEqual(
        expect.objectContaining({ type: "markdown", text: "original source" }),
      );
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          nodeType: "document",
          details: expect.objectContaining({ code: "semantic_ast_malformed" }),
        }),
      );
    }
  });

  it("keeps filling degrade capacity after an invalid custom-adapter block", async () => {
    const converter = createConverter({ adapters: [new UnderclaimingAdapter()] });
    const markdown = [
      "bad",
      ...Array.from({ length: 50 }, (_, index) => `good${String(index)}`),
    ].join("\n\n");
    const result = await converter.convert(markdown, { overflow: "degrade" });

    assertResult(result);
    expect(result.blocks).toHaveLength(50);
    expect(result.blocks.every((block) => block.type === "divider")).toBe(true);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "table",
        to: "omitted",
        reason: "Block exceeds per-message budget; omitted",
      }),
    );
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ reason: "overflow=degrade truncated to 50 blocks" }),
    );
  });

  it("degrades non-finite Mermaid numbers without emitting null chart values", async () => {
    const hugeRange = `1${"0".repeat(307)}`;
    const cases = [
      `\`\`\`mermaid\npie title Huge\n"A" : ${HUGE_DECIMAL}\n\`\`\``,
      `\`\`\`mermaid\nxychart-beta\nx-axis [A]\nbar [${HUGE_DECIMAL}]\n\`\`\``,
      `\`\`\`mermaid\nxychart-beta\nx-axis ${hugeRange} --> ${hugeRange}\nbar [1]\n\`\`\``,
    ];

    for (const markdown of cases) {
      const result = await convert(markdown, { timeoutMs: 100 });

      assertResult(result);
      expect(JSON.stringify(result.blocks)).not.toContain('"value":null');
      expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({ nodeType: "code.mermaid", to: "rich_text_preformatted" }),
      );
    }
  });
});

class UnderclaimingAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const block: Block =
      toString(node) === "bad"
        ? {
            type: "table",
            rows: [[{ type: "raw_text", text: "x".repeat(10_001) }]],
          }
        : { type: "divider" };
    return [
      {
        budget: { blocks: 0 },
        emit: (): ReadonlyArray<Block> => [block],
      },
    ];
  }
}

function assertResult(result: ConversionResult): void {
  assertOutboundPostable(result.blocks, result.text);
}

function fixedParser(node: RootContent): MarkdownParser {
  return {
    parse: async (_markdown: string, _options: ParserOptions): Promise<Root> => ({
      type: "root",
      children: [node],
    }),
  };
}

function numericTable(bodyRows: number): string {
  return `| Value |\n| ---: |\n${Array.from(
    { length: bodyRows },
    (_, index) => `| ${String(index)} |`,
  ).join("\n")}`;
}

function twentyColumnTable(): string {
  const headers = Array.from({ length: 20 }, (_, index) => `H${String(index)}`);
  const separators = [...Array.from({ length: 19 }, () => "---"), "---:"];
  const values = Array.from({ length: 20 }, (_, index) => `V${String(index)}`);
  return `| ${headers.join(" | ")} |\n| ${separators.join(" | ")} |\n| ${values.join(" | ")} |`;
}

function boundaryCorpus(): string {
  return [
    "# Header",
    "paragraph [link](https://example.com)",
    "---",
    "![diagram](https://example.com/diagram.png)",
    "| A | B | C |\n| --- | ---: | --- |\n| x | 1 | |",
    "<details><summary>Title</summary>Body</details>",
    '```mermaid\npie title Share\n"A" : 1\n"B" : 2\n```',
    "note[^1]\n\n[^1]: body",
  ].join("\n\n");
}

function pieChart(title: string): object {
  return {
    type: "data_visualization",
    title,
    chart: {
      type: "pie",
      segments: [{ label: "x", value: 1 }],
    },
  };
}
