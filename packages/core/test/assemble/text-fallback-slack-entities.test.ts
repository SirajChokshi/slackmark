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
async function projections(
  entity: string,
): Promise<{ blockText: string; markdown: string; richText: string }> {
  const inTaskList = await convert(`- [x] a ${entity} b`, { capabilities: "latest" });
  const inParagraph = await convert(`a ${entity} b`, { capabilities: "latest" });
  const block = inTaskList.blocks[0];
  if (block?.type !== "markdown") {
    throw new Error("expected markdown block");
  }
  return {
    blockText: block.text,
    markdown: inTaskList.text.replace("- [x] ", ""),
    richText: inParagraph.text,
  };
}

describe("notification text renders Slack entity syntax", () => {
  const CASES: ReadonlyArray<readonly [string, string, string]> = [
    ["local user mention", "<@U012AB3CD>", "a @U012AB3CD b"],
    ["enterprise user mention", "<@W123ABC456>", "a @W123ABC456 b"],
    ["user mention with label", "<@U012AB3CD|siraj>", "a @U012AB3CD b"],
    ["public channel reference", "<#C123ABC456|general>", "a #C123ABC456 b"],
    ["direct message reference", "<#D123ABC456>", "a #D123ABC456 b"],
    ["legacy private channel reference", "<#G123ABC456>", "a #G123ABC456 b"],
    ["here broadcast", "<!here>", "a @here b"],
    ["channel broadcast", "<!channel>", "a @channel b"],
    ["everyone broadcast", "<!everyone>", "a @everyone b"],
    ["user group", "<!subteam^S123ABC456|@team>", "a @S123ABC456 b"],
    ["labelled link", "<https://example.com|the label>", "a the label b"],
    ["bare link", "<https://example.com>", "a https://example.com b"],
    ["labelled email link", "<mailto:team@example.com|send email>", "a send email b"],
    ["date with fallback", "<!date^1392734382^{date}|Feb 18, 2014>", "a Feb 18, 2014 b"],
    [
      "date without fallback",
      "<!date^1392734382^{date_short} at {time}>",
      "a Feb 18, 2014 at 14:39 b",
    ],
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

  it.each([
    ["HTML character references", "&lt;@U012AB3CD&gt;"],
    ["Markdown backslashes", "\\<@U012AB3CD\\>"],
  ])("recognizes valid entities with %s", async (_name, entity) => {
    const { blockText, markdown, richText } = await projections(entity);

    expect(blockText).toBe("- [x] a <@U012AB3CD> b");
    expect(markdown).toBe("a @U012AB3CD b");
    expect(richText).toBe("a @U012AB3CD b");
  });

  const LITERAL_CASES: ReadonlyArray<readonly [string, string]> = [
    ["lowercase pseudo-user", "<@bad>"],
    ["channel name instead of an ID", "<#general>"],
    ["unknown special command", "<!party>"],
    ["bot object ID instead of a user ID", "<@B123ABC456>"],
    ["future-looking user prefix", "<@X123ABC456>"],
    ["future-looking channel prefix", "<#Q123ABC456>"],
    ["future-looking user-group prefix", "<!subteam^T123ABC456>"],
    ["invalid date timestamp", "<!date^soon^{date_short}>"],
    ["unknown link scheme", "<future://example.com|label>"],
    ["missing closing delimiter", "<@U012AB3CD"],
    ["doubled delimiters", "<<@U012AB3CD>>"],
  ];

  for (const [name, entity] of LITERAL_CASES) {
    it(`keeps a ${name} literal when the markdown block does`, async () => {
      const result = await convert(`- [x] a ${entity} b`, { capabilities: "latest" });
      const block = result.blocks[0];
      if (block?.type !== "markdown") {
        throw new Error("expected markdown block");
      }

      expect(block.text).toBe(`- [x] a ${entity} b`);
      expect(result.text).toBe(`- [x] a ${entity} b`);
    });
  }

  it("keeps an HTML-escaped unknown token literal after Markdown decoding", async () => {
    const result = await convert("- [x] a &lt;@bad&gt; b", { capabilities: "latest" });
    const block = result.blocks[0];
    if (block?.type !== "markdown") {
      throw new Error("expected markdown block");
    }

    expect(block.text).toBe("- [x] a <@bad> b");
    expect(result.text).toBe("- [x] a <@bad> b");
  });

  it("promotes recognized entities without rewriting unknown lookalikes in mixed text", async () => {
    const result = await convert(
      "- [x] ping <@U012AB3CD> in <#C123ABC456|general>; keep <@bad> and <!party>",
      { capabilities: "latest" },
    );

    expect(result.text).toBe("- [x] ping @U012AB3CD in #C123ABC456; keep <@bad> and <!party>");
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
