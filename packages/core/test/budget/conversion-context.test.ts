import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import { ConversionContext } from "../../src/budget/conversion-context.js";
import { RecordingDegradationCollector } from "../../src/budget/recording-degradation-collector.js";
import { RecordingReceiptCollector } from "../../src/budget/recording-receipt-collector.js";
import { StandardBudgetLedger } from "../../src/budget/standard-budget-ledger.js";
import { resolveConfig } from "../../src/converter/resolve-config.js";
import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

describe("ConversionContext footnote numbers", () => {
  it("derives numbers from footnoteOrder when footnoteNumbers is omitted", () => {
    const ctx = makeContext({ footnoteOrder: ["alpha", "beta"] });

    expect(ctx.footnoteNumbers.get("alpha")).toBe(1);
    expect(ctx.footnoteNumbers.get("beta")).toBe(2);
    expect(ctx.footnoteNumbers.get("Alpha")).toBeUndefined();
  });

  it("withDegradations keeps alias numbers instead of re-deriving from footnoteOrder", () => {
    const numbers = new Map<string, number>([
      ["alpha", 1],
      ["Alpha", 1],
      ["beta", 2],
    ]);
    const ctx = makeContext({
      footnoteNumbers: numbers,
      footnoteOrder: ["alpha", "beta"],
    });
    const probeDegradations = new RecordingDegradationCollector();
    const probe = ctx.withDegradations(probeDegradations);

    expect(probe.footnoteNumbers.get("Alpha")).toBe(1);
    expect(probe.footnoteNumbers.get("alpha")).toBe(1);
    expect(probe.footnoteNumbers.get("beta")).toBe(2);
    expect(probe.footnoteNumbers).toBe(numbers);
    expect(probe.degradations).toBe(probeDegradations);
    expect(ctx.degradations).not.toBe(probeDegradations);
    expect(Object.hasOwn(probe, "footnotes")).toBe(false);
    expect(Object.hasOwn(probe, "footnoteOrder")).toBe(false);
  });

  it("omitting both footnoteNumbers and footnoteOrder yields an empty map", () => {
    const ctx = makeContext({});

    expect(ctx.footnoteNumbers.size).toBe(0);
  });

  it("keeps resolved footnote numbers in native table cells", async () => {
    const result = await convert("| Item |\n| --- |\n| value[^alpha] |\n\n[^alpha]: note");
    validateBlocks(result.blocks);
    const table = result.blocks.find((block) => block.type === "table");

    expect(table).toBeDefined();
    expect(JSON.stringify(table)).toContain("[1]");
    expect(JSON.stringify(table)).not.toContain("[^");
    expect(result.text).toContain("value[1]");
    expect(result.text).toContain("[1] note");
  });
});

describe("createConverter operation race", () => {
  it("rejects convertToMessages when timeoutMs elapses during a hung parse", async () => {
    const converter = createConverter({ parser: new HungParser() });

    await expect(converter.convertToMessages("x", { timeoutMs: 25 })).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "conversion",
    });
  });

  it("rejects convertToMessages when the caller aborts during a hung parse", async () => {
    const controller = new AbortController();
    const converter = createConverter({ parser: new HungParser() });
    const pending = converter.convertToMessages("x", { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({
      name: "OperationAbortedError",
      stage: "conversion",
    });
  });
});

function makeContext(options: {
  readonly footnoteOrder?: ReadonlyArray<string>;
  readonly footnoteNumbers?: ReadonlyMap<string, number>;
  readonly degradations?: RecordingDegradationCollector;
}): ConversionContext {
  return new ConversionContext({
    config: resolveConfig({}, undefined, { signal: undefined, deadlineMs: undefined }),
    budget: new StandardBudgetLedger(),
    degradations: options.degradations ?? new RecordingDegradationCollector(),
    receipts: new RecordingReceiptCollector(),
    definitions: new Map(),
    ...(options.footnoteOrder === undefined ? {} : { footnoteOrder: options.footnoteOrder }),
    ...(options.footnoteNumbers === undefined ? {} : { footnoteNumbers: options.footnoteNumbers }),
    precedingHeading: undefined,
    path: "root[0]",
  });
}

class HungParser implements MarkdownParser {
  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return new Promise(() => {});
  }
}
