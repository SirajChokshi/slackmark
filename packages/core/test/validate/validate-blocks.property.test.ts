import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import { createConverter, type MarkdownParser, type ParserOptions } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { mulberry32 } from "../helpers/markdown-generator.js";

const JSON_CASES = 1_000;
const NESTED_CASES = 250;
const URL_CASES = 40;
const JSON_KEYS = [
  "type",
  "text",
  "elements",
  "child_blocks",
  "rows",
  "chart",
  "url",
  "image_url",
  "slack_file",
  "alt_text",
  "title",
  "caption",
] as const;
const TYPE_VALUES = [
  "rich_text",
  "rich_text_section",
  "rich_text_list",
  "link",
  "image",
  "context",
  "container",
  "table",
  "data_visualization",
  "future_block",
] as const;

type JsonValue =
  | null
  | boolean
  | number
  | string
  | ReadonlyArray<JsonValue>
  | { readonly [key: string]: JsonValue };

describe("validateBlocks properties", () => {
  it("is total over seeded arbitrary JSON-like values", () => {
    expect.hasAssertions();
    for (let seed = 1; seed <= JSON_CASES; seed += 1) {
      assertControlledOutcome(arbitraryJson(mulberry32(seed), 4), seed);
      assertControlledOutcome([arbitraryJson(mulberry32(seed ^ 0x51ac), 4)], seed);
    }
  });

  it("rejects future block types and safely bounds malformed nested containers", () => {
    for (let seed = 1; seed <= NESTED_CASES; seed += 1) {
      expect(() => validateBlocks([{ type: `future_${String(seed)}` }])).toThrow(
        /unsupported block/u,
      );
      assertControlledOutcome(
        [
          {
            type: "container",
            title: { type: "plain_text", text: "outer" },
            child_blocks: [arbitraryJson(mulberry32(seed), 5)],
          },
        ],
        seed,
      );
    }

    const cyclic: { type: string; child_blocks: unknown[] } = {
      type: "container",
      child_blocks: [],
    };
    cyclic.child_blocks.push(cyclic);
    expect(() => validateBlocks([cyclic])).toThrow(/cyclic block data/u);
  });

  it("keeps generated link emission and validation in agreement", async () => {
    for (let index = 0; index < URL_CASES; index += 1) {
      const cases = [
        { url: `https://example.test/${String(index)}`, valid: true },
        { url: `mailto:user${String(index)}@example.test`, valid: true },
        { url: `https:relative-${String(index)}`, valid: false },
        { url: `mailto:`, valid: false },
        { url: `/relative/${String(index)}`, valid: false },
        { url: `javascript:alert(${String(index)})`, valid: false },
      ] as const;
      for (const testCase of cases) {
        const result = await createConverter({
          parser: new StaticParser(linkRoot(testCase.url)),
        }).convert("generated link");

        const validated = validateBlocks(result.blocks);
        expect(emittedLinkUrls(validated).includes(testCase.url)).toBe(testCase.valid);
      }
    }
  });
});

function assertControlledOutcome(value: unknown, seed: number): void {
  try {
    const validated = validateBlocks(value);
    expect(Array.isArray(validated), `seed ${String(seed)} accepted a non-array`).toBe(true);
  } catch (error) {
    expect(error, `seed ${String(seed)} threw a non-Error`).toBeInstanceOf(Error);
    if (error instanceof Error) {
      expect(error.message, `seed ${String(seed)} leaked an internal exception`).toMatch(
        /^validateBlocks failed:/u,
      );
    }
  }
}

function arbitraryJson(rng: () => number, depth: number): JsonValue {
  if (depth <= 0) {
    return arbitraryScalar(rng);
  }
  const choice = Math.floor(rng() * 6);
  if (choice < 4) {
    return arbitraryScalar(rng);
  }
  const length = Math.floor(rng() * 4);
  if (choice === 4) {
    return Array.from({ length }, () => arbitraryJson(rng, depth - 1));
  }
  const value: Record<string, JsonValue> = {};
  for (let index = 0; index < length; index += 1) {
    const key = JSON_KEYS[Math.floor(rng() * JSON_KEYS.length)] ?? "type";
    value[key] =
      key === "type" && rng() < 0.7
        ? (TYPE_VALUES[Math.floor(rng() * TYPE_VALUES.length)] ?? "future_block")
        : arbitraryJson(rng, depth - 1);
  }
  return value;
}

function arbitraryScalar(rng: () => number): JsonValue {
  const choice = Math.floor(rng() * 4);
  switch (choice) {
    case 0:
      return null;
    case 1:
      return rng() < 0.5;
    case 2:
      return Math.floor(rng() * 20) - 10;
    case 3:
      return `value-${String(Math.floor(rng() * 100))}`;
    default:
      return null;
  }
}

function linkRoot(url: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          {
            type: "link",
            url,
            title: null,
            children: [{ type: "text", value: "link" }],
          },
        ],
      },
    ],
  };
}

function emittedLinkUrls(blocks: ReturnType<typeof validateBlocks>): string[] {
  const urls: string[] = [];
  for (const block of blocks) {
    if (block.type !== "rich_text") {
      continue;
    }
    for (const element of block.elements) {
      if (element.type === "rich_text_list") {
        for (const section of element.elements) {
          for (const inline of section.elements) {
            if (inline.type === "link") {
              urls.push(inline.url);
            }
          }
        }
        continue;
      }
      for (const inline of element.elements) {
        if (inline.type === "link") {
          urls.push(inline.url);
        }
      }
    }
  }
  return urls;
}

class StaticParser implements MarkdownParser {
  private readonly root: Root;

  constructor(root: Root) {
    this.root = root;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}
