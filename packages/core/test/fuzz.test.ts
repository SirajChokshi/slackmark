// Invariant fuzzing over the seeded grammar generator in
// test/helpers/markdown-generator.ts.
//
// Bounded and seeded so it can sit in the default suite: 60 documents x 4 option
// sets, each converted twice, ~1.4s. Nothing reads a clock, so a failure always
// reproduces from the seed in the message. `pnpm fuzz` runs these same
// invariants over a much wider seed space.
//
// Each invariant collects every violation and asserts the collection is empty,
// rather than failing on the first one: when a fuzz run breaks, the set of
// failing seeds is the useful output.
import { describe, expect, it } from "vitest";

import { MAX_BLOCKS_PER_MESSAGE, MESSAGE_TEXT_SAFETY_MAX_CHARS } from "../src/constants.js";
import { convert, createConverter } from "../src/index.js";
import type {
  ConvertOptions,
  ImageRenderer,
  OperationContext,
  RenderedImage,
  RenderRequest,
} from "../src/types.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";
import { generateMarkdown, mulberry32 } from "./helpers/markdown-generator.js";
import { FutureTaskNodeParser } from "./support/notification-fakes.js";

/**
 * The deep campaign (`pnpm fuzz`) widens these; the defaults are what CI runs.
 * Both paths run identical assertions, so a campaign failure reproduces in the
 * normal suite by passing the same two numbers back.
 */
const SEED = envInt("SLACKMARK_FUZZ_SEED", 0xc0ffee);
const DOCUMENTS = envInt("SLACKMARK_FUZZ_DOCUMENTS", 60);

/** Enough failures to see the pattern, few enough to stay readable. */
const MAX_REPORTED = 10;
const MAX_CUSTOM_PARSER_CASES = 96;
const MAX_INSTRUMENTED_INDEX_READS = 2_048;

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
  { name: "split overflow", options: { capabilities: "latest", overflow: "split" } },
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
        } catch (err) {
          failures.add(index, name, markdown, `invalid blocks: ${String(err)}`);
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
      } catch (err) {
        failures.add(index, "throwing renderer", markdown, `invalid blocks: ${String(err)}`);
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
      } catch (err) {
        failures.add(index, "custom parser", source, `invalid blocks: ${String(err)}`);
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
