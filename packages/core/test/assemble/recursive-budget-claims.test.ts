import type { RootContent } from "mdast";
import { describe, expect, it } from "vitest";

import type { Candidate, NodeAdapter } from "../../src/adapters/node-adapter.js";
import type { Block } from "../../src/blocks/types.js";
import type { ConversionContext } from "../../src/budget/conversion-context.js";
import { StandardBudgetLedger } from "../../src/budget/standard-budget-ledger.js";
import {
  DATA_TABLE_CELL_CHARS_MAX,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  TABLE_CELL_CHARS_MAX,
} from "../../src/constants.js";
import { createConverter } from "../../src/index.js";
import type { ConversionMessagesResult } from "../../src/types.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

const OVERSIZED_CASES: ReadonlyArray<readonly [string, Block]> = [
  ["table", nestedContainer([tableBlock(TABLE_CELL_CHARS_MAX + 1)])],
  ["data table", nestedContainer([dataTableBlock(DATA_TABLE_CELL_CHARS_MAX + 1)])],
  [
    "Markdown",
    nestedContainer([{ type: "markdown", text: "m".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS + 1) }]),
  ],
  ["charts", nestedContainer([pieChart("one"), pieChart("two"), pieChart("three")])],
];

const MALFORMED_CASES: ReadonlyArray<readonly [string, Block, string]> = [
  ["cycle", cyclicContainer(), "container cycle"],
  ["excessive depth", deeplyNestedContainer(), "maximum container depth"],
  ["excessive width", wideContainer(), "bounded work limit"],
];

describe("recursive container budget claims", () => {
  it("supports aggregate and legacy chart claims", () => {
    const ledger = new StandardBudgetLedger();
    expect(ledger.tryReserveClaim({ charts: 2 })).toBe(true);
    expect(ledger.snapshot().charts).toBe(2);
    expect(ledger.tryReserveClaim({ charts: 1 })).toBe(false);

    ledger.resetForNewMessage();
    expect(ledger.tryReserveClaim({ chart: true })).toBe(true);
    expect(ledger.snapshot().charts).toBe(1);
  });

  it.each([
    [5_000, 1],
    [5_001, 2],
  ])(
    "accounts for %i UTF-16 units in each deeply nested table",
    async (cellChars, expectedMessages) => {
      const result = await convertRepeated(nestedContainer([tableBlock(cellChars)]), 2, "split");

      expect(result.messages).toHaveLength(expectedMessages);
      expect(result.messages.flatMap((message) => message.blocks)).toHaveLength(2);
      for (const message of result.messages) {
        expect(() => validateBlocks(message.blocks)).not.toThrow();
      }
    },
  );

  it("splits on recursive table, data-table, and Markdown totals", async () => {
    const block = nestedContainer([
      tableBlock(5_001),
      dataTableBlock(10_001),
      { type: "markdown", text: "m".repeat(6_001) },
    ]);
    const result = await convertRepeated(block, 2, "split");

    expect(result.messages).toHaveLength(2);
    expect(result.messages.map((message) => message.blocks.length)).toEqual([1, 1]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "message",
        from: "single",
        to: "2 messages",
      }),
    );
    for (const message of result.messages) {
      expect(() => validateBlocks(message.blocks)).not.toThrow();
    }
  });

  it("splits two-chart containers instead of collapsing each claim to one chart", async () => {
    const block = nestedContainer([pieChart("one"), pieChart("two")]);
    const result = await convertRepeated(block, 2, "split");

    expect(result.messages).toHaveLength(2);
    expect(result.messages.map((message) => message.blocks.length)).toEqual([1, 1]);
    for (const message of result.messages) {
      expect(() => validateBlocks(message.blocks)).not.toThrow();
    }
  });

  it("degrades recursive cumulative overflow by omitting the later outer block", async () => {
    const block = nestedContainer([
      tableBlock(5_001),
      dataTableBlock(10_001),
      { type: "markdown", text: "m".repeat(6_001) },
    ]);
    const result = await convertRepeated(block, 2, "degrade");

    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]?.blocks).toHaveLength(1);
    expect(() => validateBlocks(result.messages[0]?.blocks ?? [])).not.toThrow();
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "message",
        from: "container",
        to: "omitted",
        reason: "Block exceeds per-message budget; omitted",
      }),
    );
  });

  for (const overflow of ["split", "degrade"] as const) {
    it.each(OVERSIZED_CASES)(
      `omits one recursively oversized %s block in ${overflow} mode with a degradation`,
      async (_name, block) => {
        const result = await convertRepeated(block, 1, overflow);

        expect(result.messages).toHaveLength(1);
        expect(result.messages[0]?.blocks).toEqual([]);
        expect(result.messages[0]?.text).toBe(" ");
        expect(result.degradations).toContainEqual(
          expect.objectContaining({
            nodeType: "message",
            from: "container",
            to: "omitted",
            reason: "Block exceeds per-message budget; omitted",
          }),
        );
      },
    );
  }

  it.each(MALFORMED_CASES)(
    "omits a graph with %s without unbounded traversal",
    async (_name, block, reason) => {
      const result = await convertRepeated(block, 1, "split");

      expect(result.messages[0]?.blocks).toEqual([]);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          nodeType: "message",
          from: "container",
          to: "omitted",
          reason: expect.stringContaining(reason),
        }),
      );
    },
  );

  it("counts only each outer container toward the 50-block limit", async () => {
    const nestedSections = Array.from(
      { length: 10 },
      (_, index): Block => ({
        type: "section",
        text: { type: "plain_text", text: `child ${String(index)}` },
      }),
    );
    const result = await convertRepeated(nestedContainer(nestedSections), 50, "split");

    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]?.blocks).toHaveLength(MAX_BLOCKS_PER_MESSAGE);
    expect(() => validateBlocks(result.messages[0]?.blocks ?? [])).not.toThrow();
  });
});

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
        // Deliberately reserve only the top-level slot: final assembly owns
        // recursive accounting for blocks returned by custom adapters.
        budget: { blocks: 1 },
        emit: (): ReadonlyArray<Block> => [this.block],
      },
    ];
  }
}

async function convertRepeated(
  block: Block,
  count: number,
  overflow: "split" | "degrade",
): Promise<ConversionMessagesResult> {
  const converter = createConverter({ adapters: [new FixedBlockAdapter(block)] });
  const markdown = Array.from({ length: count }, (_, index) => `item ${String(index)}`).join(
    "\r\n\r\n",
  );
  return converter.convertToMessages(markdown, { overflow });
}

function nestedContainer(children: ReadonlyArray<Block>): Block {
  return unsafeContainer([unsafeContainer(children)]);
}

function unsafeContainer(children: ReadonlyArray<Block>): Block {
  const value = {
    type: "container",
    child_blocks: children,
  };
  // Nested containers and newer child blocks are intentionally malformed at
  // the type boundary; validation and assembly still must handle runtime input.
  return value as unknown as Block;
}

function tableBlock(chars: number): Block {
  return {
    type: "table",
    rows: [[{ type: "raw_text", text: unicodeCellText(chars) }]],
  };
}

function dataTableBlock(chars: number): Block {
  return {
    type: "data_table",
    caption: "Data",
    rows: [[{ type: "raw_text", text: unicodeCellText(chars) }]],
  };
}

function pieChart(title: string): Block {
  return {
    type: "data_visualization",
    title,
    chart: {
      type: "pie",
      segments: [{ label: "value", value: 1 }],
    },
  };
}

function cyclicContainer(): Block {
  const children: Block[] = [];
  const container = unsafeContainer(children);
  children.push(container);
  return container;
}

function deeplyNestedContainer(): Block {
  let child: Block = {
    type: "section",
    text: { type: "plain_text", text: "leaf" },
  };
  for (let depth = 0; depth < MAX_BLOCKS_PER_MESSAGE + 2; depth += 1) {
    child = unsafeContainer([child]);
  }
  return child;
}

function wideContainer(): Block {
  return unsafeContainer(
    Array.from(
      { length: 11 },
      (_, index): Block => ({
        type: "section",
        text: { type: "plain_text", text: `child ${String(index)}` },
      }),
    ),
  );
}

function unicodeCellText(length: number): string {
  const cluster = "👩🏽‍💻\r\na\u0301";
  return cluster.repeat(Math.floor(length / cluster.length)) + "x".repeat(length % cluster.length);
}
