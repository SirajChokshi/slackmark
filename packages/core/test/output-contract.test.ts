import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
import { validateBlocks } from "../src/validate/validate-blocks.js";

import { assertJsonWireStable } from "./support/wire-stability.js";

const HUGE_DECIMAL = "9".repeat(309);

interface EmittedShapeCase {
  readonly markdown: string;
  readonly capabilities?: CapabilityPresetName;
}

interface SchemaMutation {
  readonly name: string;
  readonly blocks: ReadonlyArray<unknown>;
  readonly expected: RegExp;
}

interface WireMutation {
  readonly name: string;
  readonly value: unknown;
  readonly expected: RegExp;
}

const EMITTED_SHAPES = {
  rich_text: { markdown: "hello" },
  header: { markdown: "# Header" },
  divider: { markdown: "---" },
  section: { markdown: "<div>body</div>" },
  image: { markdown: "![diagram](https://example.com/diagram.png)" },
  context: { markdown: "note[^1]\n\n[^1]: body" },
  markdown: {
    markdown: "| A |\n| --- |\n| x |",
    capabilities: "2025-02",
  },
  table: { markdown: "| A | B |\n| --- | ---: |\n| x | 1 |" },
  data_table: { markdown: numericTable(50) },
  data_visualization: {
    markdown: '```mermaid\npie title Share\n"A" : 1\n"B" : 2\n```',
  },
  container: { markdown: "<details><summary>Title</summary>Body</details>" },
} as const satisfies Record<Block["type"], EmittedShapeCase>;

const SCHEMA_MUTATIONS: ReadonlyArray<SchemaMutation> = [
  {
    name: "0.6.4 null column setting",
    blocks: [
      {
        type: "table",
        rows: [[{ type: "raw_text", text: "x" }]],
        column_settings: [null],
      },
    ],
    expected: /\$\[0\]\.column_settings\[0\].*expected object/u,
  },
  {
    name: "empty raw text",
    blocks: [{ type: "table", rows: [[{ type: "raw_text", text: "" }]] }],
    expected: /blocks\[0\]\.rows\[0\]\[0\].*empty/u,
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
    expected: /blocks\[0\].*invalid rich text link URL/u,
  },
  {
    name: "invalid image URL",
    blocks: [{ type: "image", image_url: "/relative.png", alt_text: "x" }],
    expected: /blocks\[0\].*image_url invalid/u,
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
    expected: /\$\[0\]\.child_blocks\[0\].*unsupported container child/u,
  },
  {
    name: "51 blocks",
    blocks: Array.from({ length: 51 }, () => ({ type: "divider" })),
    expected: /Too many blocks/u,
  },
  {
    name: "legacy table character overflow",
    blocks: [{ type: "table", rows: [[{ type: "raw_text", text: "x".repeat(10_001) }]] }],
    expected: /table chars .* > 10000/u,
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
    expected: /data_table chars .* > 20000/u,
  },
  {
    name: "markdown character overflow",
    blocks: [{ type: "markdown", text: "x".repeat(12_001) }],
    expected: /markdown cumulative .* > 12000/u,
  },
  {
    name: "chart count overflow",
    blocks: Array.from({ length: 3 }, (_, index) => pieChart(`Chart ${String(index)}`)),
    expected: /charts 3 > 2/u,
  },
  {
    name: "unknown table-cell property",
    blocks: [{ type: "table", rows: [[{ type: "raw_text", text: "x", value: 1 }]] }],
    expected: /\$\[0\]\.rows\[0\]\[0\]\.value.*unsupported property/u,
  },
  {
    name: "unknown plain-text property",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: "x", verbatim: true },
      },
    ],
    expected: /\$\[0\]\.text\.verbatim.*unsupported property/u,
  },
  {
    name: "long block ID",
    blocks: [{ type: "divider", block_id: "x".repeat(256) }],
    expected: /blocks\[0\]\.block_id.*block_id > 255/u,
  },
  {
    name: "long legacy-table rich-cell block ID",
    blocks: [{ type: "table", rows: [[richTextBlock("x".repeat(256))]] }],
    expected: /blocks\[0\]\.rows\[0\]\[0\]\.block_id.*block_id > 255/u,
  },
  {
    name: "long data-table rich-cell block ID",
    blocks: [
      {
        type: "data_table",
        caption: "Data",
        rows: [[{ type: "raw_text", text: "H" }], [richTextBlock("x".repeat(256))]],
      },
    ],
    expected: /blocks\[0\]\.rows\[1\]\[0\]\.block_id.*block_id > 255/u,
  },
  {
    name: "header with mrkdwn text",
    blocks: [{ type: "header", text: { type: "mrkdwn", text: "x" } }],
    expected: /\$\[0\]\.text\.type.*unsupported value/u,
  },
  {
    name: "long header",
    blocks: [{ type: "header", text: { type: "plain_text", text: "x".repeat(151) } }],
    expected: /blocks\[0\].*header text > 150/u,
  },
  {
    name: "unknown rich-text element",
    blocks: [{ type: "rich_text", elements: [{ type: "future", elements: [] }] }],
    expected: /\$\[0\]\.elements\[0\]\.type.*unsupported rich_text element/u,
  },
  {
    name: "null section field",
    blocks: [{ type: "section", fields: [null] }],
    expected: /\$\[0\]\.fields\[0\].*expected object/u,
  },
  {
    name: "pie segment without label",
    blocks: [
      {
        type: "data_visualization",
        title: "x",
        chart: { type: "pie", segments: [{ value: 1 }] },
      },
    ],
    expected: /\$\[0\]\.chart\.segments\[0\]\.label.*missing required string/u,
  },
  {
    name: "string data-table page size",
    blocks: [
      {
        type: "data_table",
        caption: "x",
        page_size: "5",
        rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_text", text: "v" }]],
      },
    ],
    expected: /\$\[0\]\.page_size.*expected finite number/u,
  },
];

const sparse: unknown[] = [];
sparse.length = 1;
const cyclic: unknown[] = [];
cyclic.push(cyclic);

const WIRE_MUTATIONS: ReadonlyArray<WireMutation> = [
  { name: "non-finite number", value: [{ value: Number.POSITIVE_INFINITY }], expected: /finite/u },
  { name: "negative zero", value: [{ value: -0 }], expected: /negative zero/u },
  { name: "sparse array", value: sparse, expected: /dense/u },
  { name: "undefined array entry", value: [undefined], expected: /JSON values/u },
  { name: "function", value: [{ value: (): void => undefined }], expected: /JSON values/u },
  { name: "symbol", value: [{ value: Symbol("x") }], expected: /JSON values/u },
  { name: "bigint", value: [{ value: 1n }], expected: /JSON values/u },
  {
    name: "custom toJSON",
    value: [{ value: 1, toJSON: (): object => ({ value: 2 }) }],
    expected: /custom JSON serialization/u,
  },
  { name: "cycle", value: cyclic, expected: /cycles/u },
];

describe("outbound output contract", () => {
  it.each(Object.entries(EMITTED_SHAPES))("accepts emitted %s", async (expected, shape) => {
    const { markdown, capabilities } = shape as EmittedShapeCase;
    const result = await convert(
      markdown,
      capabilities === undefined ? undefined : { capabilities },
    );

    expect(result.blocks.some((block) => block.type === expected)).toBe(true);
    assertResult(result);
  });

  it.each(Object.keys(CAPABILITY_PRESETS) as CapabilityPresetName[])(
    "accepts the boundary corpus under %s",
    async (capabilities) => {
      const result = await convert(boundaryCorpus(), { capabilities });

      expect(() => assertResult(result)).not.toThrow();
    },
  );

  it.each(SCHEMA_MUTATIONS)("production validation rejects $name", ({ blocks, expected }) => {
    expect(() => validateBlocks(blocks)).toThrow(expected);
  });

  it.each(WIRE_MUTATIONS)("wire stability rejects $name", ({ value, expected }) => {
    expect(() => assertJsonWireStable(value, "fallback")).toThrow(expected);
  });

  it("permits intentional undefined object optionals but production rejects unknown names", () => {
    const emitted = [{ type: "divider", block_id: undefined }];
    const unknown = [{ type: "divider", unexpected: undefined }];

    expect(() => assertJsonWireStable(emitted, "fallback")).not.toThrow();
    expect(() => validateBlocks(emitted)).not.toThrow();
    expect(() => assertJsonWireStable(unknown, "fallback")).not.toThrow();
    expect(() => validateBlocks(unknown)).toThrow(/unexpected.*unsupported property/u);
  });

  it("keeps conservative legacy-table policy separate from receive validation", async () => {
    const result = await convert("| Value |\n| ---: |\n| 42 |");
    const table = result.blocks.find((block) => block.type === "table");

    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    expect(table.rows.flat().some((cell) => cell.type === "raw_number")).toBe(false);
    expect(() =>
      validateBlocks([{ type: "table", rows: [[{ type: "raw_number", value: 42, text: "42" }]] }]),
    ).not.toThrow();
    assertResult(result);
  });

  it("accepts wire-stable slack_file output and exact conversion limits", async () => {
    const slackFile = [{ type: "image", alt_text: "x", slack_file: { id: "F123" } }];
    const atTableLimit = await convert(`| H |\n| --- |\n| ${"x".repeat(9_999)} |`);
    const twentyColumns = await convert(twentyColumnTable());
    const split = await convertToMessages(
      Array.from({ length: 60 }, (_, index) => `## H${String(index)}`).join("\n\n"),
      { overflow: "split" },
    );

    expect(() => validateBlocks(slackFile)).not.toThrow();
    expect(() => assertJsonWireStable(slackFile, "fallback")).not.toThrow();
    expect(() => assertResult(atTableLimit)).not.toThrow();
    expect(() => assertResult(twentyColumns)).not.toThrow();
    split.messages.forEach((message) => {
      validateBlocks(message.blocks);
      assertJsonWireStable(message.blocks, message.text);
    });
  });

  it("fails closed to source for malformed known table ASTs", async () => {
    const cases: ReadonlyArray<RootContent> = [
      { type: "table", align: [], children: [] },
      { type: "table", align: [], children: [{ type: "tableRow", children: [] }] },
    ];
    for (const node of cases) {
      const result = await createConverter({ parser: fixedParser(node) }).convert(
        "original source",
      );

      assertResult(result);
      expect(result.blocks).toContainEqual(
        expect.objectContaining({ type: "markdown", text: "original source" }),
      );
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          details: expect.objectContaining({ code: "semantic_ast_malformed" }),
        }),
      );
    }
  });

  it("fills degrade capacity after omitting an invalid custom-adapter block", async () => {
    const converter = createConverter({ adapters: [new UnderclaimingAdapter()] });
    const markdown = ["bad", ...Array.from({ length: 50 }, (_, index) => `g${String(index)}`)].join(
      "\n\n",
    );
    const result = await converter.convert(markdown, { overflow: "degrade" });

    assertResult(result);
    expect(result.blocks).toHaveLength(50);
    expect(result.blocks.every((block) => block.type === "divider")).toBe(true);
  });

  it("degrades non-finite Mermaid numbers without null chart values", async () => {
    for (const markdown of [
      `\`\`\`mermaid\npie title Huge\n"A" : ${HUGE_DECIMAL}\n\`\`\``,
      `\`\`\`mermaid\nxychart-beta\nx-axis [A]\nbar [${HUGE_DECIMAL}]\n\`\`\``,
    ]) {
      const result = await convert(markdown);

      assertResult(result);
      expect(JSON.stringify(result.blocks)).not.toContain('"value":null');
      expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({ nodeType: "code.mermaid", to: "rich_text_preformatted" }),
      );
    }
  });

  it("terminates the late-stalling x-axis range under a child-process watchdog", () => {
    const testDirectory = dirname(fileURLToPath(import.meta.url));
    const child = spawnSync(
      resolve(testDirectory, "../node_modules/.bin/unrun"),
      [resolve(testDirectory, "mermaid/xychart-watchdog.fixture.ts")],
      { encoding: "utf8", timeout: 2_000 },
    );

    expect(child.error).toBeUndefined();
    expect(child.signal).toBeNull();
    expect(child.status).toBe(0);
    expect(child.stderr).toBe("");
  });
});

class UnderclaimingAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const block: Block =
      toString(node) === "bad"
        ? { type: "table", rows: [[{ type: "raw_text", text: "x".repeat(10_001) }]] }
        : { type: "divider" };
    return [{ budget: { blocks: 0 }, emit: (): ReadonlyArray<Block> => [block] }];
  }
}

function assertResult(result: ConversionResult): void {
  validateBlocks(result.blocks);
  assertJsonWireStable(result.blocks, result.text);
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
    chart: { type: "pie", segments: [{ label: "x", value: 1 }] },
  };
}

function richTextBlock(blockId: string): object {
  return {
    type: "rich_text",
    block_id: blockId,
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "text", text: "x" }],
      },
    ],
  };
}
