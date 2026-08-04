// @vitest-environment node

import { describe, expect, it } from "vitest";

import { tokenizeMrkdwn } from "../src/index.js";
import type { MrkdwnToken } from "../src/index.js";
import { tokenizeSlackText } from "../src/text/Mrkdwn.js";

const EMPTY_SOURCE_PROTECTION = new Uint32Array(0);

describe("mrkdwn tokenizer hardening", () => {
  it("keeps a long unterminated entity candidate literal", () => {
    const candidate = `<@${"U".repeat(65_536)}`;

    expect(tokenizeMrkdwn(candidate)).toEqual([{ kind: "text", value: candidate }]);
  });

  it.each([
    ["Latin letter before", "é:wave:", ["é", ":wave", ":"]],
    ["Latin letter after", ":wave:é", [":wave", ":é"]],
    ["CJK letter before", "文:wave:", ["文", ":wave", ":"]],
    ["astral letter before", "𝕏:wave:", ["𝕏", ":wave", ":"]],
    ["combining mark before", "e\u0301:wave:", ["e\u0301", ":wave", ":"]],
  ] as const)("keeps emoji syntax literal beside a Unicode %s", (_name, source, values) => {
    expect(tokenizeMrkdwn(source)).toEqual(
      values.map((value) => ({ kind: "text" as const, value })),
    );
    expect(tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION)).toEqual([
      { kind: "text", value: source },
    ]);
  });

  it.each([
    [
      "emoji before",
      "😀:wave:",
      [
        { kind: "text", value: "😀" },
        { kind: "emoji", name: "wave" },
      ],
    ],
    [
      "emoji after",
      ":wave:😀",
      [
        { kind: "emoji", name: "wave" },
        { kind: "text", value: "😀" },
      ],
    ],
    [
      "variation-selector emoji before",
      "❤️:wave:",
      [
        { kind: "text", value: "❤️" },
        { kind: "emoji", name: "wave" },
      ],
    ],
    [
      "variation-selector emoji after",
      ":wave:❤️",
      [
        { kind: "emoji", name: "wave" },
        { kind: "text", value: "❤️" },
      ],
    ],
    [
      "keycap emoji before",
      "1️⃣:wave:",
      [
        { kind: "text", value: "1️⃣" },
        { kind: "emoji", name: "wave" },
      ],
    ],
    [
      "keycap emoji after",
      ":wave:1️⃣",
      [
        { kind: "emoji", name: "wave" },
        { kind: "text", value: "1️⃣" },
      ],
    ],
  ] as const)("recognizes emoji syntax beside a non-word %s", (_name, source, expected) => {
    expect(tokenizeMrkdwn(source)).toEqual(expected);
    expect(tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION)).toEqual(expected);
  });

  it("preserves invalid angle candidates around a Slack entity exactly", () => {
    const source = "<x><x><@U123><x>";

    expect(tokenizeMrkdwn(source)).toEqual([
      { kind: "text", value: "<x>" },
      { kind: "text", value: "<x>" },
      { id: "U123", kind: "user" },
      { kind: "text", value: "<x>" },
    ]);
    expect(tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION)).toEqual([
      { kind: "text", value: "<x><x>" },
      { id: "U123", kind: "user" },
      { kind: "text", value: "<x>" },
    ]);
  });

  it.each([
    ["public tokenizer", tokenizeMrkdwn],
    ["Markdown text tokenizer", tokenizeMarkdownText],
  ] as const)("scales near-linearly for repeated unmatched < in the %s", (_name, tokenize) => {
    duration(tokenize, "<".repeat(10_000));
    const smallest = duration(tokenize, "<".repeat(40_000));
    const largest = duration(tokenize, "<".repeat(160_000));

    expect(largest).toBeLessThan(smallest * 6 + 20);
  });

  it.each([
    ["public tokenizer", tokenizeMrkdwn],
    ["Markdown text tokenizer", tokenizeMarkdownText],
  ] as const)(
    "scales near-linearly for repeated invalid <x> candidates in the %s",
    (_name, tokenize) => {
      duration(tokenize, "<x>".repeat(500));
      const smallest = duration(tokenize, "<x>".repeat(2_000));
      const largest = duration(tokenize, "<x>".repeat(16_000));

      expect(largest).toBeLessThan(smallest * 12 + 20);
    },
  );
});

function tokenizeMarkdownText(source: string): readonly MrkdwnToken[] {
  return tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION);
}

function duration(tokenize: (source: string) => readonly MrkdwnToken[], source: string): number {
  const start = performance.now();
  tokenize(source);
  return performance.now() - start;
}
