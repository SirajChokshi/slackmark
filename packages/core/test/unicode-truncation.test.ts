import { describe, expect, it } from "vitest";

import {
  CHART_LABEL_MAX_CHARS,
  CHART_TITLE_MAX_CHARS,
  CONTAINER_TITLE_MAX_CHARS,
  DATA_TABLE_CAPTION_MAX_CHARS,
  ELLIPSIS,
  HEADER_TEXT_MAX_CHARS,
  IMAGE_ALT_MAX_CHARS,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
} from "../src/constants.js";
import { truncateLabel } from "../src/adapters/inline.js";
import { convert, convertToMessages } from "../src/index.js";
import {
  graphemeSafeEnd,
  sliceGraphemeSafe,
  sliceRequiredGraphemeSafe,
  splitGraphemeSafe,
} from "../src/utf16.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

/** U+1F600 GRINNING FACE — encodes as the surrogate pair \uD83D\uDE00. */
const EMOJI = "😀";
/** Family emoji (ZWJ sequence) — 11 UTF-16 code units. */
const FAMILY = "👨‍👩‍👧‍👦";
const GRAPHEMES = [
  ["combining marks", "a\u0301\u0327"],
  ["variation selectors", "✊\uFE0F"],
  ["emoji modifiers", "👍🏽"],
  ["regional-indicator flags", "🇺🇸"],
  ["keycaps", "1\uFE0F\u20E3"],
  ["ZWJ families", FAMILY],
  ["ZWJ professions", "👩🏽‍💻"],
  ["CRLF", "\r\n"],
] as const;
const REQUIRED_FIELD_GRAPHEMES = GRAPHEMES.filter(([name]) => name !== "CRLF");
const RELEVANT_CUT_LIMITS = [
  ["chart label before ellipsis", CHART_LABEL_MAX_CHARS - ELLIPSIS.length],
  ["chart title before ellipsis", CHART_TITLE_MAX_CHARS - ELLIPSIS.length],
  ["container title", CONTAINER_TITLE_MAX_CHARS],
  ["data table caption", DATA_TABLE_CAPTION_MAX_CHARS],
  ["image text", IMAGE_ALT_MAX_CHARS],
  ["section text", SECTION_TEXT_MAX_CHARS],
  ["markdown chunk", MARKDOWN_CUMULATIVE_MAX_CHARS],
  ["notification text", MESSAGE_TEXT_SAFETY_MAX_CHARS],
] as const;
const REQUIRED_FIELD_LIMITS = [
  ["chart label", CHART_LABEL_MAX_CHARS],
  ["chart title", CHART_TITLE_MAX_CHARS],
  ["container/data table/header title", CONTAINER_TITLE_MAX_CHARS],
  ["image text", IMAGE_ALT_MAX_CHARS],
  ["section text", SECTION_TEXT_MAX_CHARS],
  ["markdown text", MARKDOWN_CUMULATIVE_MAX_CHARS],
  ["notification text", MESSAGE_TEXT_SAFETY_MAX_CHARS],
] as const;

// High surrogate not followed by low, or low surrogate not preceded by high.
// Non-`u` regex operates on code units, which is exactly what we must inspect.
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function expectWellFormed(value: string, label: string): void {
  expect(LONE_SURROGATE_RE.test(value), `${label} contains a lone surrogate`).toBe(false);
}

/**
 * Walk an object graph and assert every string field is well-formed UTF-16.
 * (JSON.stringify escapes lone surrogates as literal `\udXXX` text, so
 * scanning the serialized JSON would miss them.)
 */
function expectAllStringsWellFormed(value: unknown, label: string): void {
  if (typeof value === "string") {
    expectWellFormed(value, label);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      expectAllStringsWellFormed(item, `${label}[${String(i)}]`);
    });
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      expectAllStringsWellFormed(v, `${label}.${k}`);
    }
  }
}

function overLimitCluster(grapheme: string, limit: number): string {
  return `${grapheme}${"\u0301".repeat(limit + 1)}`;
}

describe("grapheme-safe slicing", () => {
  it("backs off when the cut lands mid-pair", () => {
    const text = `ab${EMOJI}`; // pair at units 2–3
    expect(graphemeSafeEnd(text, 3)).toBe(2);
    expect(sliceGraphemeSafe(text, 3)).toBe("ab");
  });

  it("keeps clean boundaries untouched", () => {
    const text = `ab${EMOJI}cd`;
    expect(graphemeSafeEnd(text, 2)).toBe(2);
    expect(graphemeSafeEnd(text, 4)).toBe(4);
    expect(sliceGraphemeSafe(text, 4)).toBe(`ab${EMOJI}`);
  });

  it("clamps out-of-range ends", () => {
    expect(graphemeSafeEnd("abc", 10)).toBe(3);
    expect(graphemeSafeEnd("abc", 0)).toBe(0);
    expect(graphemeSafeEnd("abc", -2)).toBe(0);
    expect(sliceGraphemeSafe("abc", 10)).toBe("abc");
  });

  it.each([0, 1, 2])("preserves empty source controls at a %i-unit limit", (limit) => {
    expect(sliceGraphemeSafe("", limit)).toBe("");
    expect(sliceRequiredGraphemeSafe("", limit)).toBe("");
  });

  it.each([0, 1, 2])("keeps required-field truncation within a %i-unit limit", (limit) => {
    for (const [, grapheme] of REQUIRED_FIELD_GRAPHEMES) {
      const actual = sliceRequiredGraphemeSafe(grapheme, limit);
      expect(actual.length).toBeLessThanOrEqual(limit);
      expectWellFormed(actual, grapheme);
      if (limit === 0) {
        expect(actual).toBe("");
      } else if (grapheme.length > limit) {
        expect(actual).toBe(ELLIPSIS);
      } else {
        expect(actual).toBe(grapheme);
      }
    }
  });

  it.each(REQUIRED_FIELD_LIMITS)(
    "uses one complete indicator when a single cluster exceeds the %s limit",
    (_name, limit) => {
      for (const [, grapheme] of REQUIRED_FIELD_GRAPHEMES) {
        const pathological = overLimitCluster(grapheme, limit);
        expect(sliceGraphemeSafe(pathological, limit)).toBe("");
        expect(sliceRequiredGraphemeSafe(pathological, limit)).toBe(ELLIPSIS);
      }
    },
  );

  it("does not back off across pre-existing lone surrogates", () => {
    // low-then-high is NOT a pair; the cut between them is already safe.
    const text = "a\uDE00\uD83Db";
    expect(graphemeSafeEnd(text, 2)).toBe(2);
    // high at index 1 followed by low at 2 IS a pair even if input is odd elsewhere
    const paired = "a\uD83D\uDE00";
    expect(graphemeSafeEnd(paired, 2)).toBe(1);
  });

  it.each(RELEVANT_CUT_LIMITS)(
    "does not bisect any required cluster at the %s limit",
    (_name, limit) => {
      for (const [graphemeName, grapheme] of GRAPHEMES) {
        for (let unitsInside = 1; unitsInside < grapheme.length; unitsInside += 1) {
          const prefix = "x".repeat(limit - unitsInside);
          const text = `${prefix}${grapheme}z`;
          const safe = graphemeSafeEnd(text, limit);
          expect({
            graphemeName,
            safe,
            unitsInside,
          }).toEqual({
            graphemeName,
            safe: prefix.length,
            unitsInside,
          });
          expect(sliceGraphemeSafe(text, limit)).toBe(prefix);
        }
      }
    },
  );

  it.each(RELEVANT_CUT_LIMITS)(
    "emits no partial pathological cluster at the %s limit",
    (_name, limit) => {
      const prefix = "x".repeat(limit - 1);
      const pathological = `a${"\u0301".repeat(limit + 1)}`;
      expect(sliceGraphemeSafe(`${prefix}${pathological}`, limit)).toBe(prefix);
    },
  );

  it("chunks required clusters without exceeding UTF-16 quotas or losing content", () => {
    for (const [, grapheme] of GRAPHEMES) {
      for (let unitsInside = 1; unitsInside < grapheme.length; unitsInside += 1) {
        const prefix = "x".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS - unitsInside);
        const text = `${prefix}${grapheme}z`;
        const chunks = splitGraphemeSafe(text, MARKDOWN_CUMULATIVE_MAX_CHARS);
        expect(chunks.join("")).toBe(text);
        expect(chunks[0]).toBe(prefix);
        expect(chunks.every((chunk) => chunk.length <= MARKDOWN_CUMULATIVE_MAX_CHARS)).toBe(true);
      }
    }
  });

  it("uses direct boundary lookups proportional to the output chunks", () => {
    const text = "x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 1);
    const sampleSegments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment("");
    const segmentsPrototype = Object.getPrototypeOf(sampleSegments) as {
      containing: Intl.Segments["containing"];
    };
    const containing = segmentsPrototype.containing;
    let lookupCount = 0;
    segmentsPrototype.containing = function recordingContaining(
      this: Intl.Segments,
      codeUnitIndex?: number,
    ): Intl.SegmentData | undefined {
      lookupCount += 1;
      return containing.call(this, codeUnitIndex);
    };

    try {
      const chunks = splitGraphemeSafe(text, MARKDOWN_CUMULATIVE_MAX_CHARS);
      expect(chunks).toHaveLength(4);
      expect(lookupCount).toBe(chunks.length - 1);

      lookupCount = 0;
      expect(graphemeSafeEnd(text, MESSAGE_TEXT_SAFETY_MAX_CHARS)).toBe(
        MESSAGE_TEXT_SAFETY_MAX_CHARS,
      );
      expect(lookupCount).toBe(1);
    } finally {
      segmentsPrototype.containing = containing;
    }
  });

  it("preserves exact rejoin and quota for an over-limit single cluster", () => {
    for (const [, grapheme] of REQUIRED_FIELD_GRAPHEMES) {
      const pathological = overLimitCluster(grapheme, MARKDOWN_CUMULATIVE_MAX_CHARS);
      const chunks = splitGraphemeSafe(pathological, MARKDOWN_CUMULATIVE_MAX_CHARS);
      expect(chunks.join("")).toBe(pathological);
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks.every((chunk) => chunk.length <= MARKDOWN_CUMULATIVE_MAX_CHARS)).toBe(true);
    }
  });

  it("puts only an ellipsis after the last complete cluster", () => {
    const label = `${"x".repeat(CHART_LABEL_MAX_CHARS - 2)}a\u0301z`;
    expect(truncateLabel(label, CHART_LABEL_MAX_CHARS)).toEqual({
      text: `${"x".repeat(CHART_LABEL_MAX_CHARS - 2)}${ELLIPSIS}`,
      truncated: true,
    });

    const pathological = `a${"\u0301".repeat(CHART_LABEL_MAX_CHARS)}`;
    expect(truncateLabel(pathological, CHART_LABEL_MAX_CHARS)).toEqual({
      text: ELLIPSIS,
      truncated: true,
    });
  });

  it("honors zero, one, and two-unit label quotas", () => {
    expect(truncateLabel("a\u0301", 0)).toEqual({ text: "", truncated: true });
    expect(truncateLabel("a\u0301", 1)).toEqual({ text: ELLIPSIS, truncated: true });
    expect(truncateLabel("a\u0301", 2)).toEqual({ text: "a\u0301", truncated: false });
    expect(truncateLabel("", 0)).toEqual({ text: "", truncated: false });
    expect(truncateLabel("ab", 2)).toEqual({ text: "ab", truncated: false });
  });
});

describe("grapheme-safe truncation (no partial display clusters)", () => {
  it("image alt_text clamp does not split a surrogate pair", async () => {
    // Pair straddles the 2000-unit boundary: indices 1999–2000.
    const alt = `${"a".repeat(IMAGE_ALT_MAX_CHARS - 1)}${EMOJI}`;
    const result = await convert(`![${alt}](https://example.com/pic.png)`);
    const image = result.blocks.find((b) => b.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image") return;
    expectWellFormed(image.alt_text, "alt_text");
    expect(image.alt_text.length).toBeLessThanOrEqual(IMAGE_ALT_MAX_CHARS);
    expect(result.degradations.some((d) => d.reason.includes("alt_text truncated"))).toBe(true);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("image title clamp does not split a ZWJ emoji's surrogate pair", async () => {
    // FAMILY is 11 units; repeat so a pair straddles the 2000-unit boundary.
    // 181 * 11 = 1991; pad so units 1999–2000 fall inside a surrogate pair.
    const title = `${"a".repeat(IMAGE_ALT_MAX_CHARS - 1)}${FAMILY}`;
    const md = `![pic](https://example.com/pic.png "${title}")`;
    const result = await convert(md);
    const image = result.blocks.find((b) => b.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image") return;
    expectWellFormed(image.title?.text ?? "", "image title");
    expect(result.degradations.some((d) => d.reason.includes("title truncated"))).toBe(true);
  });

  it("keeps image alt and present optional title non-empty after pathological truncation", async () => {
    const alt = overLimitCluster("🇺🇸", IMAGE_ALT_MAX_CHARS);
    const title = overLimitCluster("1\uFE0F\u20E3", IMAGE_ALT_MAX_CHARS);
    const result = await convert(`![${alt}](https://example.com/pic.png "${title}")`);
    const image = result.blocks.find((block) => block.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image") return;
    expect(image.alt_text).toBe(ELLIPSIS);
    expect(image.title?.text).toBe(ELLIPSIS);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("keeps absent optional image titles absent and defaults an empty alt", async () => {
    const result = await convert("![](https://example.com/pic.png)");
    const image = result.blocks.find((block) => block.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image") return;
    expect(image.alt_text).toBe("image");
    expect(image.title).toBeUndefined();
  });

  it("mermaid pie labels and title truncate without splitting pairs", async () => {
    // 11 emoji = 22 units > 20; slice(0, 19) would split the 10th pair.
    const label = EMOJI.repeat(11);
    // 26 emoji = 52 units > 50; slice(0, 49) would split the 25th pair.
    const title = EMOJI.repeat(26);
    const md = ["```mermaid", `pie title ${title}`, `"${label}" : 5`, `"ok" : 3`, "```"].join("\n");
    const result = await convert(md);
    const chart = result.blocks.find((b) => b.type === "data_visualization");
    expect(chart?.type).toBe("data_visualization");
    expectAllStringsWellFormed(result.blocks, "pie chart blocks");
    expect(() => validateBlocks(result.blocks)).not.toThrow();
    expect(result.degradations.some((d) => d.reason.includes("label truncated"))).toBe(true);
    expect(result.degradations.some((d) => d.reason.includes("title truncated"))).toBe(true);
  });

  it("footnote context clamp does not split a surrogate pair", async () => {
    // note = "[1] " + 2995 a's + pair straddling units 2999–3000.
    const def = `${"a".repeat(SECTION_TEXT_MAX_CHARS - 5)}${EMOJI}`;
    const result = await convert(`ref[^1]\n\n[^1]: ${def}\n`);
    const context = result.blocks.find((b) => b.type === "context");
    expect(context?.type).toBe("context");
    if (context?.type !== "context") return;
    const note = context.elements[0];
    expect(note?.type).toBe("mrkdwn");
    if (note?.type !== "mrkdwn") return;
    expectWellFormed(note.text, "footnote context");
    expect(note.text.length).toBeLessThanOrEqual(SECTION_TEXT_MAX_CHARS);
    expect(result.degradations.some((d) => d.nodeType === "footnote")).toBe(true);
  });

  it("40k notification text clamp does not split a surrogate pair", async () => {
    const md = `${"a".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS - 1)}${EMOJI}`;
    const result = await convert(md);
    expectWellFormed(result.text, "notification text");
    expect(result.text.length).toBeLessThanOrEqual(MESSAGE_TEXT_SAFETY_MAX_CHARS);
    expect(result.degradations.some((d) => d.reason.includes("40k safety limit"))).toBe(true);
  });

  it("keeps both notification truncation paths non-empty", async () => {
    const pathological = overLimitCluster("✊\uFE0F", MESSAGE_TEXT_SAFETY_MAX_CHARS);
    const defaultResult = await convert(pathological);
    const markdownFallback = await convert(pathological, {
      strategy: "markdown-block",
      capabilities: "conservative",
    });

    expect(defaultResult.text).toBe(ELLIPSIS);
    expect(markdownFallback.text).toBe(ELLIPSIS);
    expect(markdownFallback.blocks).toEqual([
      { type: "section", text: { type: "mrkdwn", text: ELLIPSIS } },
    ]);
    expect(() => validateBlocks(defaultResult.blocks)).not.toThrow();
    expect(() => validateBlocks(markdownFallback.blocks)).not.toThrow();
  });

  it("markdown-block strategy chunks on graphemes and loses no content", async () => {
    const prefix = "x".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS - 1);
    const grapheme = "a\u0301";
    const md = `${prefix}${grapheme}${"b".repeat(10)}`;
    const result = await convertToMessages(md, {
      strategy: "markdown-block",
      overflow: "split",
    });
    const texts: string[] = [];
    for (const message of result.messages) {
      for (const block of message.blocks) {
        expect(block.type).toBe("markdown");
        if (block.type === "markdown") {
          expectWellFormed(block.text, "markdown chunk");
          texts.push(block.text);
        }
      }
    }
    expect(texts.join("")).toBe(md);
    expect(texts[0]).toBe(prefix);
    expect(texts[1]?.startsWith(grapheme)).toBe(true);
    expect(texts.every((text) => text.length <= MARKDOWN_CUMULATIVE_MAX_CHARS)).toBe(true);
  });

  it("markdown-block strategy splits an individually over-limit cluster with exact rejoin", async () => {
    const pathological = overLimitCluster("👩🏽‍💻", MARKDOWN_CUMULATIVE_MAX_CHARS);
    const result = await convertToMessages(pathological, {
      strategy: "markdown-block",
      overflow: "split",
    });
    const texts = result.messages.flatMap((message) =>
      message.blocks.flatMap((block) => (block.type === "markdown" ? [block.text] : [])),
    );
    expect(texts.join("")).toBe(pathological);
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.every((text) => text.length <= MARKDOWN_CUMULATIVE_MAX_CHARS)).toBe(true);
  });

  it("container title and details body clamps do not split pairs", async () => {
    const title = `${"a".repeat(CONTAINER_TITLE_MAX_CHARS - 1)}${EMOJI}`;
    const body = `${"a".repeat(SECTION_TEXT_MAX_CHARS - 1)}${EMOJI}`;
    const md = `<details><summary>${title}</summary>${body}</details>`;
    const result = await convert(md);
    const container = result.blocks.find((b) => b.type === "container");
    expect(container?.type).toBe("container");
    if (container?.type !== "container") return;
    expectWellFormed(container.title?.text ?? "", "container title");
    expect(container.title?.text.length ?? 0).toBeLessThanOrEqual(CONTAINER_TITLE_MAX_CHARS);
    const child = container.child_blocks[0];
    expect(child?.type).toBe("section");
    if (child?.type === "section") {
      expectWellFormed(child.text?.text ?? "", "details body");
    }
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("keeps pathological container titles and section bodies non-empty", async () => {
    const title = overLimitCluster("👍🏽", CONTAINER_TITLE_MAX_CHARS);
    const body = overLimitCluster("a\u0301", SECTION_TEXT_MAX_CHARS);
    const result = await convert(`<details><summary>${title}</summary>${body}</details>`);
    const container = result.blocks.find((block) => block.type === "container");
    expect(container?.type).toBe("container");
    if (container?.type !== "container") return;
    expect(container.title?.text).toBe(ELLIPSIS);
    expect(container.child_blocks[0]).toEqual({
      type: "section",
      text: { type: "mrkdwn", text: ELLIPSIS },
    });
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("uses explicit details defaults instead of ellipses for empty source fields", async () => {
    const result = await convert("<details><summary></summary></details>");
    const container = result.blocks.find((block) => block.type === "container");
    expect(container?.type).toBe("container");
    if (container?.type !== "container") return;
    expect(container.title?.text).toBe("Details");
    expect(container.child_blocks[0]).toEqual({
      type: "section",
      text: { type: "mrkdwn", text: " " },
    });
  });

  it("data_table caption from a long heading does not split a pair", async () => {
    const heading = `${"h".repeat(149)}${EMOJI}`;
    const header = "| a | b |\n| - | - |";
    const rows = Array.from({ length: 60 }, (_, i) => `| r${String(i)} | v${String(i)} |`).join(
      "\n",
    );
    const md = `# ${heading}\n\n${header}\n${rows}\n`;
    const result = await convert(md);
    const dataTable = result.blocks.find((b) => b.type === "data_table");
    expect(dataTable?.type).toBe("data_table");
    if (dataTable?.type !== "data_table") return;
    expectWellFormed(dataTable.caption, "data_table caption");
    expect(dataTable.caption.length).toBeLessThanOrEqual(150);
  });

  it("keeps a pathological data_table caption non-empty", async () => {
    const heading = overLimitCluster("👍🏽", DATA_TABLE_CAPTION_MAX_CHARS);
    const header = "| a | b |\n| - | - |";
    const rows = Array.from({ length: 60 }, (_, i) => `| r${String(i)} | v${String(i)} |`).join(
      "\n",
    );
    const result = await convert(`# ${heading}\n\n${header}\n${rows}\n`);
    const dataTable = result.blocks.find((block) => block.type === "data_table");
    expect(dataTable?.type).toBe("data_table");
    if (dataTable?.type !== "data_table") return;
    expect(dataTable.caption).toBe(ELLIPSIS);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("does not truncate over-limit headers into required text fields", async () => {
    const exact = await convert(`# ${"h".repeat(150)}`);
    const over = await convert(`# ${overLimitCluster("🇺🇸", HEADER_TEXT_MAX_CHARS)}`);
    expect(exact.blocks[0]?.type).toBe("header");
    expect(over.blocks[0]?.type).toBe("rich_text");
    expect(() => validateBlocks(exact.blocks)).not.toThrow();
    expect(() => validateBlocks(over.blocks)).not.toThrow();
  });

  it("section fallback clamp (lone non-public image with huge alt) stays well-formed", async () => {
    // Section text is `<url|alt>`; position the pair to straddle unit 3000.
    const prefix = "<ftp://example.com/pic.png|";
    const alt = `${"a".repeat(SECTION_TEXT_MAX_CHARS - prefix.length - 1)}${EMOJI}${"a".repeat(60)}`;
    const result = await convert(`![${alt}](ftp://example.com/pic.png)`);
    const section = result.blocks.find((b) => b.type === "section");
    expect(section?.type).toBe("section");
    if (section?.type !== "section") return;
    expectWellFormed(section.text?.text ?? "", "section fallback");
    expect(section.text?.text.length ?? 0).toBeLessThanOrEqual(SECTION_TEXT_MAX_CHARS);
  });

  it("keeps the markdown strategy's section fallback non-empty at the section limit", async () => {
    const pathological = overLimitCluster("1\uFE0F\u20E3", SECTION_TEXT_MAX_CHARS);
    const result = await convert(pathological, {
      strategy: "markdown-block",
      capabilities: "conservative",
    });
    expect(result.blocks).toEqual([{ type: "section", text: { type: "mrkdwn", text: ELLIPSIS } }]);
    expect(result.text).toBe(ELLIPSIS);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });

  it("whole-result JSON stays well-formed for emoji-heavy hostile input", async () => {
    const md = [
      `# ${FAMILY.repeat(40)}`,
      EMOJI.repeat(2000),
      `> ${FAMILY.repeat(300)}`,
      `\`${EMOJI.repeat(30)}\``,
    ].join("\n\n");
    const result = await convert(md);
    expectAllStringsWellFormed(result.blocks, "blocks");
    expectWellFormed(result.text, "notification text");
    expect(() => validateBlocks(result.blocks)).not.toThrow();
  });
});
