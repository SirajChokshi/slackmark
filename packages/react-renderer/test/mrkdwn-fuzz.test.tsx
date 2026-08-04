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
    ["non-keycap mark before", "e\u20e3:wave:", ["e\u20e3", ":wave", ":"]],
    ["non-keycap mark after", ":wave:e\u20e3", [":wave", ":e\u20e3"]],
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

  it("preserves overlapping invalid angle candidates before a Slack entity exactly", () => {
    const invalid = "<x".repeat(3) + ">";
    const source = `${invalid}<@U123>`;

    expect(tokenizeMrkdwn(source)).toEqual([
      { kind: "text", value: "<x" },
      { kind: "text", value: "<x" },
      { kind: "text", value: "<x>" },
      { id: "U123", kind: "user" },
    ]);
    expect(tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION)).toEqual([
      { kind: "text", value: invalid },
      { id: "U123", kind: "user" },
    ]);
  });

  it("keeps the public unmatched-open cache linear", () => {
    const [smallest, largest] = growthDurations(
      tokenizeMrkdwn,
      unmatchedOpenSource,
      10_000,
      160_000,
    );

    expect(largest).toBeLessThan(smallest * 24 + 15);
  });

  it("keeps the Markdown-text unmatched-open cache linear", () => {
    const [smallest, largest] = growthDurations(
      tokenizeMarkdownText,
      unmatchedOpenSource,
      10_000,
      160_000,
    );

    expect(largest).toBeLessThan(smallest * 24 + 15);
  });

  it("keeps the public overlapping invalid-angle cache linear", () => {
    const [smallest, largest] = growthDurations(
      tokenizeMrkdwn,
      overlappingInvalidSource,
      2_000,
      32_000,
    );

    expect(largest).toBeLessThan(smallest * 24 + 15);
  });

  it("keeps the Markdown-text overlapping invalid-angle cache linear", () => {
    const [smallest, largest] = growthDurations(
      tokenizeMarkdownText,
      overlappingInvalidSource,
      2_000,
      32_000,
    );

    expect(largest).toBeLessThan(smallest * 24 + 15);
  });

  it("keeps closed invalid-angle scans linear in Markdown text", () => {
    const [smallest, largest] = growthDurations(
      tokenizeMarkdownText,
      closedInvalidSource,
      2_000,
      32_000,
    );

    expect(largest).toBeLessThan(smallest * 24 + 15);
  });
});

function tokenizeMarkdownText(source: string): readonly MrkdwnToken[] {
  return tokenizeSlackText(source, EMPTY_SOURCE_PROTECTION);
}

function unmatchedOpenSource(size: number): string {
  return "<".repeat(size);
}

function overlappingInvalidSource(size: number): string {
  return `${"<x".repeat(size)}>`;
}

function closedInvalidSource(size: number): string {
  return "<x>".repeat(size);
}

function growthDurations(
  tokenize: (source: string) => readonly MrkdwnToken[],
  sourceForSize: (size: number) => string,
  smallSize: number,
  largeSize: number,
): readonly [number, number] {
  tokenize(sourceForSize(500));
  const smallest = fastestDuration(tokenize, sourceForSize(smallSize));
  const largest = fastestDuration(tokenize, sourceForSize(largeSize));
  return [smallest, largest];
}

function fastestDuration(
  tokenize: (source: string) => readonly MrkdwnToken[],
  source: string,
): number {
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run += 1) {
    const start = performance.now();
    tokenize(source);
    fastest = Math.min(fastest, performance.now() - start);
  }
  return fastest;
}
