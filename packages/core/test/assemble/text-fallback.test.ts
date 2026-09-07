import { describe, expect, it } from "vitest";

import type { Block, RichTextInline } from "../../src/blocks/types.js";
import { DeterministicPlainTextRenderer } from "../../src/assemble/text-fallback.js";
import { convert } from "../../src/index.js";

function richTextBlock(elements: ReadonlyArray<RichTextInline>): Block {
  return {
    type: "rich_text",
    elements: [{ type: "rich_text_section", elements }],
  };
}

function dateBlock(timestamp: number, format: string, fallback?: string): Block {
  return richTextBlock([
    { type: "date", timestamp, format, url: undefined, fallback, style: undefined },
  ]);
}

describe("mention inlines in notification text", () => {
  const renderer = new DeterministicPlainTextRenderer();

  it("emits Slack tokens for user, channel, usergroup, and broadcast inlines", () => {
    expect(
      renderer.renderFromBlocks([
        richTextBlock([
          { type: "user", user_id: "U012AB3CD" },
          { type: "text", text: " " },
          { type: "channel", channel_id: "C123ABC456" },
          { type: "text", text: " " },
          { type: "usergroup", usergroup_id: "S123ABC456" },
          { type: "text", text: " " },
          { type: "broadcast", range: "here" },
        ]),
      ]),
    ).toBe("<@U012AB3CD> <#C123ABC456> <!subteam^S123ABC456> <!here>");
  });
});

describe("date inline in notification text", () => {
  const renderer = new DeterministicPlainTextRenderer();

  it("formats date tokens deterministically in UTC instead of dumping the raw format", () => {
    // 1392734382 = 2014-02-18T14:39:42Z
    const text = renderer.renderFromBlocks([dateBlock(1392734382, "{date_short} at {time}")]);
    expect(text).toBe("Feb 18, 2014 at 14:39");
  });

  it("prefers the explicit fallback when present", () => {
    const text = renderer.renderFromBlocks([
      dateBlock(1392734382, "{date_short}", "the launch date"),
    ]);
    expect(text).toBe("the launch date");
  });

  it("degrades unknown tokens to the ISO date", () => {
    const text = renderer.renderFromBlocks([dateBlock(1392734382, "{ago}")]);
    expect(text).toBe("2014-02-18");
  });

  it("renders long, numeric, and seconds tokens", () => {
    const text = renderer.renderFromBlocks([
      dateBlock(1392734382, "{date_long} | {date_num} | {time_secs}"),
    ]);
    expect(text).toBe("Tuesday, February 18th, 2014 | 2014-02-18 | 14:39:42");
  });

  it("renders {date} with ordinal+year and {date_slash} month-first like Slack", () => {
    const text = renderer.renderFromBlocks([dateBlock(1392734382, "{date} / {date_slash}")]);
    expect(text).toBe("February 18th, 2014 / 02/18/2014");
  });

  it("falls back to the raw timestamp when the instant is outside Date range", () => {
    const text = renderer.renderFromBlocks([dateBlock(9999999999999, "{date_short}")]);
    expect(text).toBe("9999999999999");
  });

  it("keeps notification text readable end-to-end for <!date^…> without fallback", async () => {
    const result = await convert("Posted <!date^1392734382^{date_short} at {time}> ok");
    expect(result.text).toBe("Posted Feb 18, 2014 at 14:39 ok");
    expect(result.text).not.toContain("{date_short}");
  });
});

describe("list notification text", () => {
  it("preserves ordered starts, nesting, and continuation numbering", async () => {
    const result = await convert(`3. alpha
   1. nested
4. beta`);

    expect(result.text).toBe(`3. alpha
  1. nested
4. beta`);
  });

  it("preserves nesting for bullet lists", async () => {
    const result = await convert(`- alpha
  - nested
- beta`);

    expect(result.text).toBe(`• alpha
  • nested
• beta`);
  });

  it("indents loose ordered-list continuations beneath the marker", async () => {
    const result = await convert(`5. first

   6\\. literal continuation
6. last`);

    expect(result.text).toBe(`5. first
   6. literal continuation
6. last`);
  });

  it("indents loose bullet-list continuations beneath the marker", async () => {
    const result = await convert(`- first

  1\\. literal continuation
- last`);

    expect(result.text).toBe(`• first
  1. literal continuation
• last`);
  });

  it("preserves ordered numbering in the unicode task fallback", async () => {
    const result = await convert(
      `3. [ ] alpha
4. [x] beta`,
      { capabilities: "conservative" },
    );

    expect(result.text).toBe(`3. ☐ alpha
4. ☑ beta`);
  });
});
