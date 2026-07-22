import { describe, expect, it } from "vitest";

import {
  CONTAINER_TITLE_MAX_CHARS,
  IMAGE_ALT_MAX_CHARS,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
} from "../src/constants.js";
import { convert, convertToMessages } from "../src/index.js";
import { sliceSurrogateSafe, surrogateSafeEnd } from "../src/utf16.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

/** U+1F600 GRINNING FACE — encodes as the surrogate pair \uD83D\uDE00. */
const EMOJI = "😀";
/** Family emoji (ZWJ sequence) — 11 UTF-16 code units. */
const FAMILY = "👨‍👩‍👧‍👦";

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

describe("surrogateSafeEnd / sliceSurrogateSafe", () => {
  it("backs off one unit when the cut lands mid-pair", () => {
    const text = `ab${EMOJI}`; // pair at units 2–3
    expect(surrogateSafeEnd(text, 3)).toBe(2);
    expect(sliceSurrogateSafe(text, 3)).toBe("ab");
  });

  it("keeps clean boundaries untouched", () => {
    const text = `ab${EMOJI}cd`;
    expect(surrogateSafeEnd(text, 2)).toBe(2);
    expect(surrogateSafeEnd(text, 4)).toBe(4);
    expect(sliceSurrogateSafe(text, 4)).toBe(`ab${EMOJI}`);
  });

  it("clamps out-of-range ends", () => {
    expect(surrogateSafeEnd("abc", 10)).toBe(3);
    expect(surrogateSafeEnd("abc", 0)).toBe(0);
    expect(surrogateSafeEnd("abc", -2)).toBe(0);
    expect(sliceSurrogateSafe("abc", 10)).toBe("abc");
  });

  it("does not back off across pre-existing lone surrogates", () => {
    // low-then-high is NOT a pair; the cut between them is already safe.
    const text = "a\uDE00\uD83Db";
    expect(surrogateSafeEnd(text, 2)).toBe(2);
    // high at index 1 followed by low at 2 IS a pair even if input is odd elsewhere
    const paired = "a\uD83D\uDE00";
    expect(surrogateSafeEnd(paired, 2)).toBe(1);
  });

  it("every cut position over a ZWJ family emoji string yields well-formed halves", () => {
    const text = FAMILY.repeat(3);
    for (let end = 0; end <= text.length; end += 1) {
      const safe = surrogateSafeEnd(text, end);
      expect(safe).toBeLessThanOrEqual(end);
      expect(end - safe).toBeLessThanOrEqual(1);
      expectWellFormed(text.slice(0, safe), `head at ${String(end)}`);
      expectWellFormed(text.slice(safe), `tail at ${String(end)}`);
    }
  });
});

describe("unicode-safe truncation (no lone surrogates in output)", () => {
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

  it("markdown-block strategy chunking never splits a pair and loses no content", async () => {
    // Pair straddles the 12000-unit chunk boundary: indices 11999–12000.
    const md = `${"a".repeat(11_999)}${EMOJI}${"b".repeat(10)}`;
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
    // The emoji must survive intact across the chunk boundary.
    expect(texts.join("")).toBe(md);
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
