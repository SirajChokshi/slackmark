import { describe, expect, it } from "vitest";

import { MAX_BLOCKS_PER_MESSAGE } from "../src/constants.js";
import { convert } from "../src/index.js";
import type {
  ImageRenderer,
  OperationContext,
  RenderedImage,
  RenderRequest,
} from "../src/types.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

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

function hostileMarkdown(rng: () => number): string {
  const chunks = [
    "**[",
    "```\nunclosed",
    "# ".repeat(5) + "deep",
    "- ".repeat(20) + "item",
    "| a | b |\n| - | - |\n" + "| x | y |\n".repeat(30),
    ":wave: :not_a_real_emoji_zzz:",
    "中文 العربية עברית",
    "\u0001\u0002\u0000",
    "> [!CAUTION]\n> boom",
    "![x](data:image/png;base64,xx)",
    "[ref][missing]",
    '```mermaid\npie\n"A" : -1\n```',
    "```dot\ndigraph { a -> b }\n```",
    "$$\n\\frac{a}{b}\n$$",
    // Mixed inline HTML: unclosed, unknown, nested, and anchor tags.
    "x <b><i>never closed",
    "a <kbd>k</kbd> <b>b</b> <bad attr='1'>junk</bad>",
    '<a href="https://x.example/a">l</a> <code>c</code> <br/> tail',
    "<@U0AA11> <b><!here></b> &lt;fake&gt;",
  ];
  const n = 3 + Math.floor(rng() * 8);
  const parts: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const idx = Math.floor(rng() * chunks.length);
    parts.push(chunks[idx] ?? "");
  }
  // 100-deep list
  if (rng() > 0.5) {
    parts.push(
      Array.from({ length: 100 }, (_, i) => `${"  ".repeat(i % 10)}- L${String(i)}`).join("\n"),
    );
  }
  return parts.join("\n\n");
}

describe("fuzz invariants", () => {
  it("never throws; always valid ≤50 blocks; non-empty text", async () => {
    const rng = mulberry32(0xc0ffee);
    for (let i = 0; i < 40; i += 1) {
      const md = hostileMarkdown(rng);
      let result;
      try {
        result = await convert(md);
      } catch (err) {
        throw new Error(`threw on seed iter ${String(i)}: ${String(err)}\n---\n${md}`);
      }
      expect(result.blocks.length).toBeLessThanOrEqual(MAX_BLOCKS_PER_MESSAGE);
      expect(() => validateBlocks(result.blocks)).not.toThrow();
      expect(result.text.length).toBeGreaterThan(0);
    }
  });

  it("never loses an image URL without saying so", async () => {
    // Generalises the nested-image case: wherever an image goes, either its URL reaches
    // the output or a degradation accounts for it. Silent omission is the bug.
    const wrappers = [
      (img: string) => img,
      (img: string) => `[${img}](https://example.com/target)`,
      (img: string) => `> ${img}`,
      (img: string) => `- ${img}`,
      (img: string) => `# ${img}`,
      (img: string) => `**${img}**`,
      (img: string) => `| a |\n| --- |\n| ${img} |`,
      (img: string) => `[**${img}** and text](https://example.com/target)`,
    ];
    for (const [index, wrap] of wrappers.entries()) {
      const url = `https://example.com/img${String(index)}.png`;
      const result = await convert(wrap(`![alt${String(index)}](${url})`));
      const reached = JSON.stringify(result.blocks).includes(url) || result.text.includes(url);
      const accounted = result.degradations.some((d) => d.nodeType === "image");
      expect(
        reached || accounted,
        `image URL vanished with no degradation from: ${wrap("![alt](url)")}`,
      ).toBe(true);
    }
  });

  it("keeps hostile renderer failures scoped to renderable nodes", async () => {
    const rng = mulberry32(0xbadc0de);
    const renderer = new ThrowingRenderer();
    for (let i = 0; i < 40; i += 1) {
      const md = hostileMarkdown(rng);
      let result;
      try {
        result = await convert(md, { enableMath: true, renderers: [renderer] });
      } catch (err) {
        throw new Error(`renderer escaped on seed iter ${String(i)}: ${String(err)}\n---\n${md}`);
      }
      expect(result.blocks.length).toBeLessThanOrEqual(MAX_BLOCKS_PER_MESSAGE);
      expect(() => validateBlocks(result.blocks)).not.toThrow();
      expect(result.text.length).toBeGreaterThan(0);
    }
  });
});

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
