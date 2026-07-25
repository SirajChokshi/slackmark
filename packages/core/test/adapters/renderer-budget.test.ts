import { describe, expect, it } from "vitest";

import { CodeFenceAdapter } from "../../src/adapters/code-fence-adapter.js";
import { MathBlockAdapter } from "../../src/adapters/math-block-adapter.js";
import { MermaidFenceAdapter } from "../../src/adapters/mermaid-fence-adapter.js";
import type { NodeAdapter } from "../../src/adapters/node-adapter.js";
import type { Block } from "../../src/blocks/types.js";
import { ConversionContext } from "../../src/budget/conversion-context.js";
import { RecordingDegradationCollector } from "../../src/budget/recording-degradation-collector.js";
import { RecordingReceiptCollector } from "../../src/budget/recording-receipt-collector.js";
import { resolveConfig } from "../../src/converter/resolve-config.js";
import { RemarkMarkdownParser } from "../../src/parsers/remark-markdown-parser.js";
import { AdapterRegistry } from "../../src/registry/adapter-registry.js";
import { MermaidPieParser } from "../../src/mermaid/mermaid-pie-parser.js";
import { MermaidXyChartParser } from "../../src/mermaid/mermaid-xychart-parser.js";
import type { BudgetClaim, BudgetLedger, BudgetSnapshot, Degradation } from "../../src/types.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";

describe("renderer candidate budget gates", () => {
  it("does not call a generic-fence renderer when its candidate cannot reserve budget", async () => {
    const renderer = new FakeImageRenderer({ lang: "dot" });
    const emitted = await emitWithFirstClaimDenied(
      "```dot\ndigraph { a -> b }\n```",
      new CodeFenceAdapter(),
      renderer,
      false,
    );

    expect(hasPreformattedBlock(emitted.blocks)).toBe(true);
    expect(renderer.canRenderCalls).toEqual([]);
    expect(renderer.calls).toEqual([]);
    expect(emitted.degradations).toEqual([]);
  });

  it("does not call a math renderer when its candidate cannot reserve budget", async () => {
    const renderer = new FakeImageRenderer({ lang: "math" });
    const emitted = await emitWithFirstClaimDenied(
      "$$\nx^2\n$$",
      new MathBlockAdapter(),
      renderer,
      true,
    );

    expect(hasPreformattedBlock(emitted.blocks)).toBe(true);
    expect(renderer.canRenderCalls).toEqual([]);
    expect(renderer.calls).toEqual([]);
    expect(
      emitted.degradations.some(
        (item) => item.nodeType === "math" && item.to === "rich_text_preformatted",
      ),
    ).toBe(true);
  });

  it("reports a budget-skipped Mermaid renderer without claiming it declined", async () => {
    const renderer = new FakeImageRenderer({ lang: "mermaid" });
    const emitted = await emitWithFirstClaimDenied(
      "```mermaid\nflowchart LR\nA-->B\n```",
      new MermaidFenceAdapter({
        pieParser: new MermaidPieParser(),
        xyParser: new MermaidXyChartParser(),
      }),
      renderer,
      false,
    );

    expect(hasPreformattedBlock(emitted.blocks)).toBe(true);
    expect(renderer.canRenderCalls).toEqual([]);
    expect(renderer.calls).toEqual([]);
    expect(emitted.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "code.mermaid",
        reason: "Renderer candidate skipped by message budget; emitting mermaid source",
      }),
    );
    expect(
      emitted.degradations.some((item) => item.reason.includes("No native chart / renderer image")),
    ).toBe(false);
  });
});

async function emitWithFirstClaimDenied(
  markdown: string,
  adapter: NodeAdapter,
  renderer: FakeImageRenderer,
  enableMath: boolean,
): Promise<{
  readonly blocks: ReadonlyArray<Block>;
  readonly degradations: ReadonlyArray<Degradation>;
}> {
  const parser = new RemarkMarkdownParser();
  const root = await parser.parse(markdown, {
    enableMath,
    enableInlineMath: false,
    enableFrontmatter: false,
  });
  const node = root.children[0];
  if (node === undefined) {
    throw new Error("Expected parsed node");
  }

  const degradations = new RecordingDegradationCollector();
  const context = new ConversionContext({
    config: resolveConfig(
      {
        capabilities: "latest",
        enableMath,
        renderers: [renderer],
      },
      undefined,
      { signal: undefined, deadlineMs: undefined },
    ),
    budget: new DenyFirstClaimBudgetLedger(),
    degradations,
    receipts: new RecordingReceiptCollector(),
    definitions: new Map(),
    footnotes: new Map(),
    footnoteOrder: [],
    precedingHeading: undefined,
    path: "root[0]",
  });
  const blocks = await new AdapterRegistry([adapter]).emit(node, context);
  return { blocks, degradations: degradations.all() };
}

class DenyFirstClaimBudgetLedger implements BudgetLedger {
  readonly maxBlocks: number;
  private claims: number;

  constructor() {
    this.maxBlocks = 50;
    this.claims = 0;
  }

  tryReserveClaim(_claim: BudgetClaim | undefined): boolean {
    this.claims += 1;
    return this.claims > 1;
  }

  snapshot(): BudgetSnapshot {
    return {
      blocks: 0,
      tableChars: 0,
      dataTableChars: 0,
      markdownChars: 0,
      charts: 0,
      totalChars: 0,
    };
  }

  restore(_snapshot: BudgetSnapshot): void {}

  resetForNewMessage(): void {
    this.claims = 0;
  }
}

function hasPreformattedBlock(blocks: ReadonlyArray<Block>): boolean {
  return blocks.some(
    (block) =>
      block.type === "rich_text" &&
      block.elements.some((element) => element.type === "rich_text_preformatted"),
  );
}
