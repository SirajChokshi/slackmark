import { describe, expect, it } from "vitest";

import { StandardBudgetLedger } from "../../src/budget/standard-budget-ledger.js";
import { convert, convertToMessages } from "../../src/index.js";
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
