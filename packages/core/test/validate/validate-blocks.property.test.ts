import { describe, expect, it } from "vitest";

import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { mulberry32 } from "../helpers/markdown-generator.js";

const JSON_CASES = 1_000;
const NESTED_CASES = 250;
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
