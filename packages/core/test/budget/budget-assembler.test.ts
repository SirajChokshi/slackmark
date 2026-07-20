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
});
