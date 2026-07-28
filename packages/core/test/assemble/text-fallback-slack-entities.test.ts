// The notification text is what Slack shows in a push notification and the
// sidebar, so a mangled mention there is user-visible. A `markdown` block's
// projection stripped `#` and `>` everywhere, which ate the `#` of a channel
// reference and the `>` closing every Slack entity: `<@U123>` became `<@U123`.
// Shipped in 0.6.1.
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

/**
 * A task list is the reachable route to a `markdown` block, and a paragraph is the
 * structured `rich_text` control. Both projections must agree.
 */
async function projections(entity: string): Promise<{ markdown: string; richText: string }> {
  const inTaskList = await convert(`- [x] a ${entity} b`, { capabilities: "latest" });
  const inParagraph = await convert(`a ${entity} b`, { capabilities: "latest" });
  expect(inTaskList.blocks[0]?.type).toBe("markdown");
  return {
    markdown: inTaskList.text.replace("- [x] ", ""),
    richText: inParagraph.text,
  };
}

describe("notification text renders Slack entity syntax", () => {
  const CASES: ReadonlyArray<readonly [string, string, string]> = [
    ["user mention", "<@U123>", "a @U123 b"],
    ["user mention with label", "<@U123|siraj>", "a @U123 b"],
    ["channel reference", "<#C123|general>", "a #C123 b"],
    ["here broadcast", "<!here>", "a @here b"],
    ["channel broadcast", "<!channel>", "a @channel b"],
    ["everyone broadcast", "<!everyone>", "a @everyone b"],
    ["user group", "<!subteam^S123|@team>", "a @S123 b"],
    ["labelled link", "<https://example.com|the label>", "a the label b"],
    ["bare link", "<https://example.com>", "a https://example.com b"],
    ["date with fallback", "<!date^1392734382^{date}|Feb 18, 2014>", "a Feb 18, 2014 b"],
  ];

  for (const [name, entity, expected] of CASES) {
    it(`keeps a ${name} readable and matches the rich_text projection`, async () => {
      const { markdown, richText } = await projections(entity);

      expect(markdown).toBe(expected);
      expect(richText).toBe(expected);
    });
  }

  it("never leaves a dangling angle bracket", async () => {
    const dangling: string[] = [];
    for (const [, entity] of CASES) {
      const { markdown } = await projections(entity);
      if (markdown.includes("<") || markdown.includes(">")) {
        dangling.push(`${entity} -> ${markdown}`);
      }
    }
    expect(dangling).toEqual([]);
  });

  it("still strips heading and blockquote markers at line starts", async () => {
    const result = await convert("# Heading\n\n> quoted line");

    expect(result.text).toBe("Heading\nquoted line");
  });

  it("keeps a greater-than sign that is not a blockquote marker", async () => {
    const result = await convert("- [x] 3 > 2 and 1 < 2");

    expect(result.text).toBe("- [x] 3 > 2 and 1 < 2");
  });
});
