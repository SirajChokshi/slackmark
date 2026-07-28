// @vitest-environment node
//
// slackmark and react-blockkit are released together and expected to interoperate, but
// nothing exercised that: the packages are tested apart, and `converter-compatibility.ts`
// only checks the types line up. These seeded documents go the whole way — markdown,
// through core, into rendered markup — so a block core learns to emit that the renderer
// cannot draw fails here rather than in an application.

import { convert, convertToMessages, validateBlocks, type ConvertOptions } from "slackmark";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit, parseBlockKitData } from "../src/index.js";

/** Seeded so a failure names a reproducible case. Matches `packages/core/test/fuzz.test.ts`. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHUNKS: readonly string[] = [
  "# Heading with ümlaut and ß",
  "**bold** _em_ `code` [link](https://example.test/a?b=1&c=%C3%A9#frag)",
  "![alt](https://example.test/img.png)",
  "[![alt](https://example.test/i.png)](https://example.test/t)",
  "> [!CAUTION]\n> boom ü",
  "| a | b |\n| - | - |\n| ü | 𝕏 |\n| x | y |",
  "- [x] done\n- [ ] todo https://example.test/cb",
  "```js\nconst url = 'https://example.test/incode';\n```",
  ":wave: :not_a_real_emoji_zzz:",
  "<@U0AA11> <!here> <#C123|general>",
  "x[^1]\n\n[^1]: see https://example.test/fn",
  "$$\n\\frac{a}{b}\n$$",
  "Emoji: 👨‍👩‍👧‍👦 🇺🇸 e\u0301",
  "Control chars: \u0001\u0002\u0000",
  "---\n\n***",
  Array.from({ length: 40 }, (_, index) => `${"  ".repeat(index % 6)}- L${String(index)}`).join(
    "\n",
  ),
];

const OPTION_SETS: readonly ConvertOptions[] = [
  {},
  { overflow: "split" },
  { overflow: "degrade" },
  { strategy: "markdown-block" },
  { enableMath: true },
];

function document(seed: number): string {
  const rng = mulberry32(seed);
  const count = 2 + Math.floor(rng() * 5);
  const parts: string[] = [];
  for (let index = 0; index < count; index += 1) {
    parts.push(CHUNKS[Math.floor(rng() * CHUNKS.length)] ?? "");
  }
  return parts.join("\n\n");
}

/**
 * React separates adjacent text nodes with an empty comment; it is invisible in the DOM,
 * so it must not count as lost content when we look for a URL in the markup.
 */
function visibleText(html: string): string {
  return html
    .replace(/<!-- -->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
}

function urlsIn(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") {
    found.push(...(value.match(/https:\/\/[^\s"'<>)|]+/g) ?? []));
    return found;
  }
  if (Array.isArray(value)) {
    for (const item of value) urlsIn(item, found);
    return found;
  }
  if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) urlsIn(item, found);
  }
  return found;
}

const SEEDS = Array.from({ length: 60 }, (_, index) => 0x9a5e0000 + index);

function overLimitCluster(grapheme: string, limit: number): string {
  return `${grapheme}${"\u0301".repeat(limit + 1)}`;
}

describe("markdown to Block Kit to React", () => {
  it.each(SEEDS)("keeps every block core emits renderable (seed %i)", async (seed) => {
    const markdown = document(seed);
    const options = OPTION_SETS[seed % OPTION_SETS.length] ?? {};
    const result = await convert(markdown, options);

    expect(() => {
      validateBlocks(result.blocks);
    }).not.toThrow();
    expect(() => parseBlockKitData({ blocks: result.blocks })).not.toThrow();

    const html = renderToString(<BlockKit data={{ blocks: result.blocks }} />);
    expect(html).not.toContain("[object Object]");
    for (const type of new Set(result.blocks.map((block) => block.type))) {
      expect(html, `no marker for ${type}`).toContain(`data-block-type="${type}"`);
    }
    expect(renderToString(<BlockKit data={{ blocks: result.blocks }} />)).toBe(html);
  });

  it.each(SEEDS)("carries every URL core emits into the markup (seed %i)", async (seed) => {
    const markdown = document(seed);
    const options = OPTION_SETS[seed % OPTION_SETS.length] ?? {};
    const result = await convert(markdown, options);
    const html = visibleText(renderToString(<BlockKit data={{ blocks: result.blocks }} />));

    for (const url of new Set(urlsIn(result.blocks))) {
      expect(html, `renderer dropped ${url}`).toContain(url);
    }
  });

  it.each(SEEDS)("renders every split message the same way (seed %i)", async (seed) => {
    const markdown = document(seed);
    const result = await convertToMessages(markdown, { overflow: "split" });
    for (const message of result.messages) {
      expect(() => {
        validateBlocks(message.blocks);
      }).not.toThrow();
      expect(() => parseBlockKitData({ blocks: message.blocks })).not.toThrow();
      expect(renderToString(<BlockKit data={{ blocks: message.blocks }} />)).not.toContain(
        "[object Object]",
      );
    }
  });

  it.each([
    ["empty", '["", Jan]'],
    ["duplicate mixed", '[Jan, "Jan"]'],
    ["post-truncation colliding", '[abcdefghijklmnopqrstA, "abcdefghijklmnopqrstB"]'],
    ["grapheme-safe truncation colliding", '["xxxxxxxxx👨‍👩‍👧‍👦A", "xxxxxxxxx👨‍👩‍👧‍👦B"]'],
  ])("keeps %s xychart categories out of strict native blocks", async (_case, xAxis) => {
    const result = await convert(`\`\`\`mermaid
xychart-beta
x-axis ${xAxis}
bar [10, 20]
\`\`\``);

    expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
    expect(() => parseBlockKitData({ blocks: result.blocks })).not.toThrow();
  });

  it("keeps valid near-limit mixed xychart categories strictly renderable", async () => {
    const result = await convert(`\`\`\`mermaid
xychart-beta
x-axis [abcdefghijklmnopqrst, "xxxxxxxxx👨‍👩‍👧‍👦", abcdefghijklmnopqrstu]
bar [10, 20, 30]
\`\`\``);

    expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(true);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
    expect(() => parseBlockKitData({ blocks: result.blocks })).not.toThrow();
  });

  it("strictly validates every emitted required field after pathological truncation", async () => {
    const alt = overLimitCluster("🇺🇸", 2_000);
    const imageTitle = overLimitCluster("1\uFE0F\u20E3", 2_000);
    const containerTitle = overLimitCluster("👍🏽", 150);
    const sectionText = overLimitCluster("a\u0301", 3_000);
    const caption = overLimitCluster("✊\uFE0F", 150);
    const tableRows = Array.from(
      { length: 60 },
      (_, index) => `| row ${String(index)} | value ${String(index)} |`,
    ).join("\n");
    const markdown = [
      `![${alt}](https://example.test/image.png "${imageTitle}")`,
      `<details><summary>${containerTitle}</summary>${sectionText}</details>`,
      `# ${caption}`,
      "| name | value |",
      "| --- | --- |",
      tableRows,
    ].join("\n\n");
    const result = await convert(markdown);

    expect(result.text.length).toBeGreaterThan(0);
    expect(() => validateBlocks(result.blocks)).not.toThrow();
    expect(() => parseBlockKitData({ blocks: result.blocks })).not.toThrow();
    expect(renderToString(<BlockKit data={{ blocks: result.blocks }} />)).not.toContain(
      "[object Object]",
    );
  });

  it("strictly validates both non-empty notification and section fallback paths", async () => {
    const markdown = overLimitCluster("👩🏽‍💻", 40_000);
    const results = await Promise.all([
      convert(markdown),
      convert(markdown, {
        strategy: "markdown-block",
        capabilities: "conservative",
      }),
    ]);

    for (const result of results) {
      expect(result.text.length).toBeGreaterThan(0);
      expect(result.text.length).toBeLessThanOrEqual(40_000);
      expect(() => validateBlocks(result.blocks)).not.toThrow();
      expect(() => parseBlockKitData({ blocks: result.blocks })).not.toThrow();
    }
  });

  it("keeps over-limit markdown clusters exactly rejoinable and strictly valid", async () => {
    const markdown = overLimitCluster("1\uFE0F\u20E3", 12_000);
    const result = await convertToMessages(markdown, {
      strategy: "markdown-block",
      overflow: "split",
    });
    const chunks: string[] = [];

    for (const message of result.messages) {
      expect(() => validateBlocks(message.blocks)).not.toThrow();
      expect(() => parseBlockKitData({ blocks: message.blocks })).not.toThrow();
      for (const block of message.blocks) {
        if (block.type === "markdown") {
          chunks.push(block.text);
        }
      }
    }
    expect(chunks.join("")).toBe(markdown);
  });
});
