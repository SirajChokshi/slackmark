// Invariant fuzzing over the seeded grammar generator in
// test/helpers/markdown-generator.ts.
//
// Bounded and seeded so it can sit in the default suite. Nothing reads a clock,
// so a failure always reproduces from the seed in the message. `pnpm fuzz`
// runs these same invariants over a much wider seed space.
//
// Each invariant collects every violation and asserts the collection is empty,
// rather than failing on the first one: when a fuzz run breaks, the set of
// failing seeds is the useful output.
import { describe, expect, it } from "vitest";

import { StandardBudgetLedger } from "../src/budget/standard-budget-ledger.js";
import {
  DATA_TABLE_CELL_CHARS_MAX,
  DATA_VISUALIZATION_MAX_PER_MESSAGE,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  TABLE_CELL_CHARS_MAX,
} from "../src/constants.js";
import { convert, convertToMessages, createConverter } from "../src/index.js";
import type {
  BudgetClaim,
  BudgetSnapshot,
  ConversionMessage,
  ConvertOptions,
  ImageRenderer,
  OperationContext,
  RenderedImage,
  RenderRequest,
} from "../src/types.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";
import {
  generateBudgetMarkdown,
  generateMarkdown,
  mulberry32,
} from "./helpers/markdown-generator.js";
import { FutureTaskNodeParser } from "./support/notification-fakes.js";
import { assertJsonWireStable } from "./support/wire-stability.js";

/**
 * The deep campaign (`pnpm fuzz`) widens these; the defaults are what CI runs.
 * Both paths run identical assertions, so a campaign failure reproduces in the
 * normal suite by passing the same two numbers back.
 */
const SEED = envInt("SLACKMARK_FUZZ_SEED", 0xc0ffee);
const DOCUMENTS = envInt("SLACKMARK_FUZZ_DOCUMENTS", 60);
const BUDGET_DOCUMENTS = Math.max(1, Math.ceil(DOCUMENTS / 3));

/** Enough failures to see the pattern, few enough to stay readable. */
const MAX_REPORTED = 10;
const MAX_CUSTOM_PARSER_CASES = 96;
const MAX_INSTRUMENTED_INDEX_READS = 2_048;
const BUDGET_TOKEN_RE = /budget-\d+/g;

const OPTION_SETS: ReadonlyArray<{ readonly name: string; readonly options: ConvertOptions }> = [
  { name: "defaults", options: {} },
  {
    name: "everything on",
    options: {
      capabilities: "latest",
      enableMath: true,
      enableInlineMath: true,
      enableFrontmatter: true,
    },
  },
  { name: "conservative", options: { capabilities: "conservative" } },
];

describe("fuzz invariants", () => {
  it("never throws; always valid ≤50 blocks; non-empty bounded text", async () => {
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      for (const { name, options } of OPTION_SETS) {
        let result;
        try {
          result = await convert(markdown, options);
        } catch (err) {
          failures.add(index, name, markdown, `convert threw: ${String(err)}`);
          continue;
        }
        if (result.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
          failures.add(index, name, markdown, `emitted ${String(result.blocks.length)} blocks`);
        }
        try {
          validateBlocks(result.blocks);
          assertJsonWireStable(result.blocks, result.text);
        } catch (err) {
          failures.add(index, name, markdown, `invalid output contract: ${String(err)}`);
        }
        if (result.text.length === 0) {
          failures.add(index, name, markdown, "fallback text was empty");
        }
        if (result.text.length > MESSAGE_TEXT_SAFETY_MAX_CHARS) {
          failures.add(index, name, markdown, `text was ${String(result.text.length)} chars`);
        }
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("keeps random mixed boundary documents valid in degrade and split modes", async () => {
    const failures = new FailureLog();
    for (let index = 0; index < BUDGET_DOCUMENTS && !failures.full; index += 1) {
      const markdown = generateBudgetMarkdown(mulberry32(SEED + index));
      const expectedTokens = budgetTokensIn(markdown);
      try {
        const degraded = await convert(markdown, {
          capabilities: "latest",
          overflow: "degrade",
        });
        recordMessageFailures(
          index,
          "mixed degrade",
          markdown,
          [degraded],
          expectedTokens,
          "surviving",
          failures,
        );

        const split = await convertToMessages(markdown, {
          capabilities: "latest",
          overflow: "split",
        });
        recordMessageFailures(
          index,
          "mixed split",
          markdown,
          split.messages,
          expectedTokens,
          "complete",
          failures,
        );
      } catch (err) {
        failures.add(index, "mixed budgets", markdown, `convert threw: ${String(err)}`);
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("keeps random ledger reservations atomic across restore and reset", () => {
    const failures: string[] = [];
    for (let index = 0; index < DOCUMENTS && failures.length < MAX_REPORTED; index += 1) {
      const rng = mulberry32(SEED + index);
      const enforceChartCap = rng() < 0.5;
      const ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE, { enforceChartCap });
      const checkpoints: BudgetSnapshot[] = [];

      for (let step = 0; step < 100; step += 1) {
        const action = rng();
        if (action < 0.08) {
          ledger.resetForNewMessage();
          const afterReset = ledger.snapshot();
          if (!budgetSnapshotsEqual(afterReset, emptyBudgetSnapshot())) {
            failures.push(
              `seed ${String(SEED + index)}, step ${String(step)}: reset left ` +
                JSON.stringify(afterReset),
            );
            break;
          }
          continue;
        }
        if (action < 0.16) {
          checkpoints.push(ledger.snapshot());
          continue;
        }
        if (action < 0.24 && checkpoints.length > 0) {
          const checkpoint = checkpoints[randomInt(rng, 0, checkpoints.length - 1)];
          if (checkpoint !== undefined) {
            ledger.restore(checkpoint);
            const afterRestore = ledger.snapshot();
            if (!budgetSnapshotsEqual(afterRestore, checkpoint)) {
              failures.push(
                `seed ${String(SEED + index)}, step ${String(step)}: restored ` +
                  `${JSON.stringify(afterRestore)} instead of ${JSON.stringify(checkpoint)}`,
              );
              break;
            }
          }
          continue;
        }

        const claim = randomBudgetClaim(rng);
        const before = ledger.snapshot();
        const modeledAfter = addBudgetClaim(before, claim);
        const expected = budgetSnapshotFits(modeledAfter, enforceChartCap);
        const accepted = ledger.tryReserveClaim(claim);
        const after = ledger.snapshot();
        const stateMatchesModel = accepted
          ? budgetSnapshotsEqual(after, modeledAfter)
          : budgetSnapshotsEqual(after, before);
        if (accepted !== expected || !stateMatchesModel) {
          failures.push(
            `seed ${String(SEED + index)}, step ${String(step)}: claim ${JSON.stringify(claim)} ` +
              `expected ${String(expected)}, accepted ${String(accepted)}, ` +
              `before ${JSON.stringify(before)}, modeled ${JSON.stringify(modeledAfter)}, ` +
              `after ${JSON.stringify(after)}`,
          );
          break;
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("is deterministic: the same input and options convert identically twice", async () => {
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      for (const { name, options } of OPTION_SETS) {
        const first = JSON.stringify(await convert(markdown, options));
        const second = JSON.stringify(await convert(markdown, options));
        if (first !== second) {
          failures.add(index, name, markdown, "second conversion differed from the first");
        }
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("never loses a link or image URL without saying so", async () => {
    // Wherever a link or image ends up, either its URL reaches the output or a
    // degradation accounts for it. Silent omission is the bug.
    const wrappers: ReadonlyArray<(target: string) => string> = [
      (target) => target,
      (target) => `> ${target}`,
      (target) => `- ${target}`,
      (target) => `- [x] ${target}`,
      (target) => `# ${target}`,
      (target) => `**${target}**`,
      (target) => `| a |\n| --- |\n| ${target} |`,
      (target) => `> | a |\n> | --- |\n> | ${target} |`,
      (target) => `- item\n\n  > ${target}`,
      (target) => `see[^a]\n\n[^a]: ${target}`,
    ];
    const silent: string[] = [];
    for (const [index, wrap] of wrappers.entries()) {
      for (const kind of ["image", "link"] as const) {
        const url = `https://example.com/${kind}${String(index)}.png`;
        const target = kind === "image" ? `![alt](${url})` : `[label](${url})`;
        const markdown = wrap(target);
        const result = await convert(markdown);
        const reached = JSON.stringify(result.blocks).includes(url) || result.text.includes(url);
        const accounted = result.degradations.some((d) => d.from === url || d.nodeType === kind);
        if (!reached && !accounted) {
          silent.push(markdown);
        }
      }
    }
    expect(silent).toEqual([]);
  });

  it("keeps hostile renderer failures scoped to renderable nodes", async () => {
    const renderer = new ThrowingRenderer();
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      let result;
      try {
        result = await convert(markdown, { enableMath: true, renderers: [renderer] });
      } catch (err) {
        failures.add(index, "throwing renderer", markdown, `escaped convert(): ${String(err)}`);
        continue;
      }
      if (result.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
        failures.add(
          index,
          "throwing renderer",
          markdown,
          `emitted ${String(result.blocks.length)} blocks`,
        );
      }
      try {
        validateBlocks(result.blocks);
        assertJsonWireStable(result.blocks, result.text);
      } catch (err) {
        failures.add(
          index,
          "throwing renderer",
          markdown,
          `invalid output contract: ${String(err)}`,
        );
      }
      if (result.text.length === 0) {
        failures.add(index, "throwing renderer", markdown, "fallback text was empty");
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("keeps injected future ASTs total, bounded, readable, and inert", async () => {
    const failures = new FailureLog();
    const cases = Math.min(DOCUMENTS, MAX_CUSTOM_PARSER_CASES);
    for (let index = 0; index < cases && !failures.full; index += 1) {
      const seed = SEED + index;
      const source = `custom parser source ${String(seed)}`;
      const fixture = customParserAstCase(seed);
      let result;
      try {
        result = await createConverter({
          parser: new FutureTaskNodeParser(fixture.node),
        }).convert(source);
      } catch (err) {
        failures.add(index, "custom parser", source, `convert threw: ${String(err)}`);
        continue;
      }
      if (result.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
        failures.add(
          index,
          "custom parser",
          source,
          `emitted ${String(result.blocks.length)} blocks`,
        );
      }
      try {
        validateBlocks(result.blocks);
        assertJsonWireStable(result.blocks, result.text);
      } catch (err) {
        failures.add(index, "custom parser", source, `invalid output contract: ${String(err)}`);
      }
      if (result.text.length === 0 || result.text.length > MESSAGE_TEXT_SAFETY_MAX_CHARS) {
        failures.add(
          index,
          "custom parser",
          source,
          `fallback text was ${String(result.text.length)} chars`,
        );
      }
      if (!result.text.includes("known") && !result.text.includes(source)) {
        failures.add(index, "custom parser", source, "readable known/source fallback was lost");
      }
      if (JSON.stringify(result.blocks).includes('"type":"user"')) {
        failures.add(index, "custom parser", source, "future-node Slack syntax became semantic");
      }
      const indexedReads = fixture.indexedReads();
      if (indexedReads > MAX_INSTRUMENTED_INDEX_READS) {
        failures.add(
          index,
          "custom parser",
          source,
          `sparse proxy received ${String(indexedReads)} indexed reads`,
        );
      }
    }
    expect(failures.reported).toEqual([]);
  });
});

/**
 * One document per seed rather than one PRNG drawn down across the whole run, so
 * document N reproduces on its own instead of only as the Nth draw of a chain.
 */
function documentFor(index: number): string {
  return generateMarkdown(mulberry32(SEED + index));
}

interface CustomParserAstCase {
  readonly node: unknown;
  readonly indexedReads: () => number;
}

function customParserAstCase(seed: number): CustomParserAstCase {
  const noIndexedReads = (): number => 0;
  const marker = `future <@U012AB3CD> ${String(seed)}`;
  const variant = seed % 12;
  if (variant === 0) {
    return {
      node: { type: `future-${String(seed)}`, value: marker },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 1) {
    return { node: { type: "future", alt: marker }, indexedReads: noIndexedReads };
  }
  if (variant === 2) {
    return {
      node: {
        type: "future",
        children: [
          { type: "text", value: marker },
          { type: "future-child", value: "readable sibling" },
        ],
      },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 3) {
    return {
      node: {
        get type(): never {
          throw new Error("hostile type getter");
        },
        value: marker,
      },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 4) {
    return {
      node: {
        type: "future",
        get value(): never {
          throw new Error("hostile value getter");
        },
        children: [{ type: "text", value: marker }],
      },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 5) {
    const revoked = Proxy.revocable([], {});
    revoked.revoke();
    return {
      node: { type: "future", children: revoked.proxy },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 6) {
    const cyclic: { type: string; children: unknown[] } = {
      type: "future",
      children: [],
    };
    cyclic.children.push({ type: "text", value: marker }, cyclic);
    return { node: cyclic, indexedReads: noIndexedReads };
  }
  if (variant === 7) {
    const shared = { type: "text", value: marker };
    return {
      node: { type: "future", children: [shared, shared] },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 8) {
    let deep: unknown = { type: "text", value: marker };
    for (let depth = 0; depth < 300; depth += 1) {
      deep = { type: "future", children: [deep] };
    }
    return { node: deep, indexedReads: noIndexedReads };
  }
  if (variant === 9) {
    return {
      node: {
        type: "future",
        children: Array.from({ length: 300 }, () => ({ type: "text", value: marker })),
      },
      indexedReads: noIndexedReads,
    };
  }
  if (variant === 10) {
    const sparse: unknown[] = [];
    sparse.length = 100_000;
    let indexedReads = 0;
    const children = new Proxy(sparse, {
      get(value, property, receiver): unknown {
        if (
          typeof property === "string" &&
          property.length > 0 &&
          Number.isInteger(Number(property))
        ) {
          indexedReads += 1;
        }
        return Reflect.get(value, property, receiver);
      },
    });
    return {
      node: { type: "future", children },
      indexedReads: () => indexedReads,
    };
  }
  const target = [{ type: "text", value: marker }];
  let indexedReads = 0;
  const children = new Proxy(target, {
    get(value, property, receiver): unknown {
      if (property === "0") {
        indexedReads += 1;
        throw new Error("hostile child getter");
      }
      return Reflect.get(value, property, receiver);
    },
  });
  return {
    node: { type: "future", children },
    indexedReads: () => indexedReads,
  };
}

function recordMessageFailures(
  index: number,
  optionSet: string,
  markdown: string,
  messages: ReadonlyArray<ConversionMessage>,
  expectedTokens: ReadonlyArray<string>,
  tokenExpectation: "surviving" | "complete",
  failures: FailureLog,
): void {
  if (messages.length === 0) {
    failures.add(index, optionSet, markdown, "emitted no messages");
    return;
  }
  for (const [messageIndex, message] of messages.entries()) {
    if (message.blocks.length === 0) {
      failures.add(index, optionSet, markdown, `message ${String(messageIndex)} had no blocks`);
    }
    if (message.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
      failures.add(
        index,
        optionSet,
        markdown,
        `message ${String(messageIndex)} emitted ${String(message.blocks.length)} blocks`,
      );
    }
    try {
      validateBlocks(message.blocks);
      assertJsonWireStable(message.blocks, message.text);
    } catch (err) {
      failures.add(
        index,
        optionSet,
        markdown,
        `message ${String(messageIndex)} invalid output contract: ${String(err)}`,
      );
    }
    if (message.text.trim().length === 0) {
      failures.add(index, optionSet, markdown, `message ${String(messageIndex)} text was empty`);
    }
    if (message.text.length > MESSAGE_TEXT_SAFETY_MAX_CHARS) {
      failures.add(
        index,
        optionSet,
        markdown,
        `message ${String(messageIndex)} text was ${String(message.text.length)} chars`,
      );
    }
    const next = messages[messageIndex + 1];
    if (message.blocks.at(-1)?.type === "divider" && next?.blocks[0]?.type === "context") {
      failures.add(
        index,
        optionSet,
        markdown,
        `message ${String(messageIndex)} orphaned a footnote divider`,
      );
    }
  }
  const payloadTokens = messages.flatMap((message) =>
    budgetTokensIn(JSON.stringify(message.blocks)),
  );
  const notificationTokens = messages.flatMap((message) => budgetTokensIn(message.text));
  if (!stringArraysEqual(notificationTokens, payloadTokens)) {
    failures.add(
      index,
      optionSet,
      markdown,
      `notification tokens ${JSON.stringify(notificationTokens)} did not match ` +
        `surviving payload tokens ${JSON.stringify(payloadTokens)}`,
    );
  }
  if (!isOrderedSubset(payloadTokens, expectedTokens)) {
    failures.add(
      index,
      optionSet,
      markdown,
      `payload tokens ${JSON.stringify(payloadTokens)} changed source order`,
    );
  }
  if (tokenExpectation === "complete" && !stringArraysEqual(payloadTokens, expectedTokens)) {
    failures.add(
      index,
      optionSet,
      markdown,
      `split payload omitted tokens: expected ${JSON.stringify(expectedTokens)}, ` +
        `received ${JSON.stringify(payloadTokens)}`,
    );
  }
}

function budgetTokensIn(text: string): ReadonlyArray<string> {
  return text.match(BUDGET_TOKEN_RE) ?? [];
}

function stringArraysEqual(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isOrderedSubset(candidate: ReadonlyArray<string>, source: ReadonlyArray<string>): boolean {
  let candidateIndex = 0;
  for (const token of source) {
    if (token === candidate[candidateIndex]) {
      candidateIndex += 1;
    }
  }
  return candidateIndex === candidate.length;
}

function randomBudgetClaim(rng: () => number): BudgetClaim | undefined {
  if (rng() < 0.05) {
    return undefined;
  }
  const chartClaim: BudgetClaim =
    rng() < 0.5 ? { charts: randomInt(rng, 0, 3) } : { chart: rng() < 0.25 };
  return {
    blocks: randomInt(rng, 0, 12),
    tableChars: randomInt(rng, 0, 4_000),
    dataTableChars: randomInt(rng, 0, 6_000),
    markdownChars: randomInt(rng, 0, 4_000),
    totalChars: randomInt(rng, 0, 15_000),
    ...chartClaim,
  };
}

function addBudgetClaim(snapshot: BudgetSnapshot, claim: BudgetClaim | undefined): BudgetSnapshot {
  if (claim === undefined) {
    return snapshot;
  }
  return {
    blocks: snapshot.blocks + (claim.blocks ?? 0),
    tableChars: snapshot.tableChars + (claim.tableChars ?? 0),
    dataTableChars: snapshot.dataTableChars + (claim.dataTableChars ?? 0),
    markdownChars: snapshot.markdownChars + (claim.markdownChars ?? 0),
    charts: snapshot.charts + (claim.charts ?? (claim.chart === true ? 1 : 0)),
    totalChars: snapshot.totalChars + (claim.totalChars ?? 0),
  };
}

function budgetSnapshotFits(snapshot: BudgetSnapshot, enforceChartCap: boolean): boolean {
  return (
    snapshot.blocks <= MAX_BLOCKS_PER_MESSAGE &&
    snapshot.tableChars <= TABLE_CELL_CHARS_MAX &&
    snapshot.dataTableChars <= DATA_TABLE_CELL_CHARS_MAX &&
    snapshot.markdownChars <= MARKDOWN_CUMULATIVE_MAX_CHARS &&
    (!enforceChartCap || snapshot.charts <= DATA_VISUALIZATION_MAX_PER_MESSAGE) &&
    snapshot.totalChars <= MESSAGE_TEXT_SAFETY_MAX_CHARS
  );
}

function emptyBudgetSnapshot(): BudgetSnapshot {
  return {
    blocks: 0,
    tableChars: 0,
    dataTableChars: 0,
    markdownChars: 0,
    charts: 0,
    totalChars: 0,
  };
}

function budgetSnapshotsEqual(left: BudgetSnapshot, right: BudgetSnapshot): boolean {
  return (
    left.blocks === right.blocks &&
    left.tableChars === right.tableChars &&
    left.dataTableChars === right.dataTableChars &&
    left.markdownChars === right.markdownChars &&
    left.charts === right.charts &&
    left.totalChars === right.totalChars
  );
}

function randomInt(rng: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Violations found so far, each carrying the command that reproduces it. */
class FailureLog {
  readonly reported: string[] = [];

  get full(): boolean {
    return this.reported.length >= MAX_REPORTED;
  }

  add(index: number, optionSet: string, markdown: string, what: string): void {
    if (this.full) {
      return;
    }
    this.reported.push(
      [
        what,
        `option set: ${optionSet}`,
        `reproduce: SLACKMARK_FUZZ_SEED=${String(SEED + index)} SLACKMARK_FUZZ_DOCUMENTS=1 pnpm --filter slackmark test fuzz`,
        `markdown: ${JSON.stringify(markdown.slice(0, 400))}`,
      ].join("\n"),
    );
  }
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer, got ${raw}`);
  }
  return parsed;
}

class ThrowingRenderer implements ImageRenderer {
  readonly id: string;
  readonly output: "url";

  constructor() {
    this.id = "throwing";
    this.output = "url";
  }

  canRender(req: RenderRequest): boolean {
    return req.lang === "mermaid" || req.lang === "dot" || req.lang === "math";
  }

  render(_req: RenderRequest, _context: OperationContext): Promise<RenderedImage | null> {
    return Promise.reject(new Error("hostile renderer failure"));
  }
}
