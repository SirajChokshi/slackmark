import type { RootContent } from "mdast";
import { describe, expect, it } from "vitest";

import type { Candidate, NodeAdapter } from "../../src/adapters/node-adapter.js";
import type { Block } from "../../src/blocks/types.js";
import type { ConversionContext } from "../../src/budget/conversion-context.js";
import { StandardBudgetLedger } from "../../src/budget/standard-budget-ledger.js";
import { convert, convertToMessages, createConverter } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

describe("budget + assembler", () => {
  it("tracks chart cap of 2", () => {
    const ledger = new StandardBudgetLedger();
    expect(ledger.tryReserveClaim({ chart: true })).toBe(true);
    expect(ledger.tryReserveClaim({ chart: true })).toBe(true);
    expect(ledger.tryReserveClaim({ chart: true })).toBe(false);
  });

  it("tracks markdown 12k cumulative", () => {
    const ledger = new StandardBudgetLedger();
    expect(ledger.tryReserveClaim({ markdownChars: 12_000 })).toBe(true);
    expect(ledger.tryReserveClaim({ markdownChars: 1 })).toBe(false);
  });

  it("splits at 50 blocks when overflow=split", async () => {
    const parts = Array.from({ length: 60 }, (_, i) => `## H${String(i)}\n\npara ${String(i)}`);
    const md = parts.join("\n\n");
    const result = await convertToMessages(md, { overflow: "split" });
    expect(result.messages.length).toBeGreaterThan(1);
    for (const msg of result.messages) {
      expect(msg.blocks.length).toBeLessThanOrEqual(50);
      validateBlocks(msg.blocks);
      expect(msg.text.trim().length).toBeGreaterThan(0);
    }
  });

  it("degrades when overflow is not split", async () => {
    const parts = Array.from({ length: 60 }, (_, i) => `## H${String(i)}\n\npara ${String(i)}`);
    const result = await convert(parts.join("\n\n"), { overflow: "degrade" });
    expect(result.blocks.length).toBeLessThanOrEqual(50);
    validateBlocks(result.blocks);
    expect(
      result.degradations.some(
        (d) => d.reason.includes("budget exhausted") || d.nodeType === "message",
      ),
    ).toBe(true);
  });

  it("keeps every paragraph when 60 of them coalesce into one block", async () => {
    const parts = Array.from({ length: 60 }, (_, i) => `Paragraph ${String(i + 1)}.`);
    const result = await convert(parts.join("\n\n"));
    validateBlocks(result.blocks);
    // They coalesce into a single rich_text block, so the 50-block budget must not have
    // been spent one paragraph at a time before assembly merged them.
    expect(result.blocks).toHaveLength(1);
    const rendered = JSON.stringify(result.blocks);
    for (const part of parts) {
      expect(rendered).toContain(part);
    }
    expect(result.text).toContain("Paragraph 60.");
    expect(result.degradations).toHaveLength(0);
  });

  it("still caps blocks at 50 when the content cannot coalesce", async () => {
    const parts = Array.from({ length: 60 }, (_, i) => `## H${String(i)}`);
    const result = await convert(parts.join("\n\n"));
    validateBlocks(result.blocks);
    expect(result.blocks).toHaveLength(50);
    expect(result.text.trim().length).toBeGreaterThan(0);
    expect(result.degradations.some((d) => d.reason.includes("budget exhausted"))).toBe(true);
  });

  it("third chart degrades when cap hit", async () => {
    const chart = (n: string): string => `\`\`\`mermaid
pie title ${n}
"A" : 1
"B" : 2
\`\`\``;
    const result = await convert([chart("One"), chart("Two"), chart("Three")].join("\n\n"));
    validateBlocks(result.blocks);
    const charts = result.blocks.filter((b) => b.type === "data_visualization");
    expect(charts.length).toBeLessThanOrEqual(2);
    expect(result.degradations.length).toBeGreaterThan(0);
  });

  it("convert() with overflow=split still degrades instead of dropping messages", async () => {
    const parts = Array.from({ length: 60 }, (_, i) => `## H${String(i)}\n\npara ${String(i)}`);
    const result = await convert(parts.join("\n\n"), { overflow: "split" });
    expect(result.blocks.length).toBeLessThanOrEqual(50);
    validateBlocks(result.blocks);
    expect(
      result.degradations.some(
        (d) => d.reason.includes("budget exhausted") || d.nodeType === "message",
      ),
    ).toBe(true);
  });

  it("preserves footnote blocks when degrading near the 50-block cap", async () => {
    const headers = Array.from({ length: 49 }, (_, i) => `## H${String(i)}`).join("\n\n");
    const md = `${headers}\n\nSee note[^a].\n\n[^a]: Footnote body`;
    const result = await convert(md, { overflow: "degrade" });
    expect(result.blocks.length).toBeLessThanOrEqual(50);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "context")).toBe(true);
    expect(
      result.degradations.some(
        (d) => d.reason.includes("footnote") || d.reason.includes("truncated body"),
      ),
    ).toBe(true);
  });

  it("markdown-block strategy still goes through assembler for overflow", async () => {
    const md = "hello world";
    const result = await convertToMessages(md, {
      strategy: "markdown-block",
      overflow: "split",
    });
    expect(result.messages.length).toBe(1);
    validateBlocks(result.messages[0]?.blocks ?? []);
    expect(result.messages[0]?.blocks.some((b) => b.type === "markdown")).toBe(true);
    expect(result.messages[0]?.text.trim().length).toBeGreaterThan(0);
  });

  it("resets markdown budgets before assembling split messages", async () => {
    const task = (character: string): string => `- [ ] ${character.repeat(4_500)}`;
    const md = [task("a"), "## Between", task("b"), "## After", task("c")].join("\n\n");
    const result = await convertToMessages(md, { overflow: "split" });
    const markdownBlocks = result.messages.flatMap((message) =>
      message.blocks.filter((block) => block.type === "markdown"),
    );

    expect(markdownBlocks).toHaveLength(3);
    expect(result.messages.length).toBeGreaterThan(1);
    for (const message of result.messages) {
      validateBlocks(message.blocks);
    }
  });

  it.each([
    [5_000, 1],
    [5_001, 2],
  ])(
    "accounts for %i UTF-16 units in each nested table while splitting messages",
    async (cellChars, expectedMessages) => {
      const converter = createConverter({
        adapters: [new NestedTableAdapter(cellChars)],
      });
      const result = await converter.convertToMessages("first\r\n\r\nsecond", {
        overflow: "split",
      });

      expect(result.messages).toHaveLength(expectedMessages);
      expect(result.messages.flatMap((message) => message.blocks)).toHaveLength(2);
      for (const message of result.messages) {
        expect(() => validateBlocks(message.blocks)).not.toThrow();
      }
    },
  );

  it("splits multiple full-size markdown chunks into separate messages", async () => {
    const result = await convertToMessages("x".repeat(24_000), {
      strategy: "markdown-block",
      overflow: "split",
    });

    expect(result.messages).toHaveLength(2);
    expect(
      result.messages.flatMap((message) =>
        message.blocks.filter((block) => block.type === "markdown"),
      ),
    ).toHaveLength(2);
    for (const message of result.messages) {
      validateBlocks(message.blocks);
    }
  });

  it("rich heading falls back to text-only when image budget is exhausted", async () => {
    const headers = Array.from({ length: 49 }, (_, i) => `## H${String(i)}`).join("\n\n");
    const md = `${headers}\n\n# Title ![cat](https://example.com/cat.png)`;
    const result = await convert(md, { overflow: "degrade" });
    validateBlocks(result.blocks);
    expect(result.blocks.length).toBeLessThanOrEqual(50);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(
      result.degradations.some(
        (d) =>
          d.nodeType === "heading" &&
          (d.reason.includes("hoisted heading images") || d.reason.includes("budget exhausted")),
      ),
    ).toBe(true);
  });

  it("split mode resets chart budget per message", async () => {
    const chart = (n: string): string => `\`\`\`mermaid
pie title ${n}
"A" : 1
"B" : 2
\`\`\``;
    // Force early split with many headings, then more charts than one message allows.
    const filler = Array.from({ length: 48 }, (_, i) => `## F${String(i)}`).join("\n\n");
    const md = [filler, chart("One"), chart("Two"), chart("Three"), chart("Four")].join("\n\n");
    const result = await convertToMessages(md, { overflow: "split" });
    expect(result.messages.length).toBeGreaterThan(1);
    const totalCharts = result.messages.reduce(
      (n, m) => n + m.blocks.filter((b) => b.type === "data_visualization").length,
      0,
    );
    expect(totalCharts).toBeGreaterThan(2);
    for (const msg of result.messages) {
      const charts = msg.blocks.filter((b) => b.type === "data_visualization");
      expect(charts.length).toBeLessThanOrEqual(2);
      validateBlocks(msg.blocks);
    }
  });
});

class NestedTableAdapter implements NodeAdapter {
  private readonly cellChars: number;

  constructor(cellChars: number) {
    this.cellChars = cellChars;
  }

  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(_node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const text = unicodeCellText(this.cellChars);
    return [
      {
        budget: { blocks: 1, tableChars: text.length },
        emit: (): ReadonlyArray<Block> => [
          {
            type: "container",
            child_blocks: [
              {
                type: "table",
                rows: [[{ type: "raw_text", text }]],
              },
            ],
          },
        ],
      },
    ];
  }
}

function unicodeCellText(length: number): string {
  const cluster = "👩🏽‍💻\r\na\u0301";
  return cluster.repeat(Math.floor(length / cluster.length)) + "x".repeat(length % cluster.length);
}
