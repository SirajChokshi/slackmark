// Slack's mention parser only recognizes tokens inside <...>:
// docs.slack.dev/messaging/formatting-message-text
//   <@U…> / <@W…>  user
//   <#C…>          channel
//   <!subteam^S…>  user group
//   <!here>        broadcast
//
// convert() already builds the matching rich_text inlines for the Block Kit
// body. The notification string is the top-level `text` field Slack uses for
// push notifications and to decide who to ping. Walking those inlines into
// `@U09029B9XSM` (no brackets) is silent — Slack never notifies.
import { describe, expect, it } from "vitest";

import { DeterministicPlainTextRenderer } from "../../src/assemble/text-fallback.js";
import type { Block, RichTextInline } from "../../src/blocks/types.js";
import { convert } from "../../src/index.js";

const USER_ID = "U09029B9XSM";
const CHANNEL_ID = "C123ABC456";
const USERGROUP_ID = "S123ABC456";

function richTextBlock(elements: ReadonlyArray<RichTextInline>): Block {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements,
      },
    ],
  };
}

function firstSectionInlines(blocks: ReadonlyArray<Block>): ReadonlyArray<RichTextInline> {
  const rich = blocks.find((block) => block.type === "rich_text");
  if (rich?.type !== "rich_text") {
    throw new Error("expected rich_text");
  }
  const section = rich.elements[0];
  if (section?.type !== "rich_text_section") {
    throw new Error("expected rich_text_section");
  }
  return section.elements;
}

describe("notification text keeps Slack mention tokens", () => {
  const renderer = new DeterministicPlainTextRenderer();

  const RENDERER_CASES: ReadonlyArray<readonly [string, ReadonlyArray<RichTextInline>, string]> = [
    [
      "user mention",
      [
        { type: "text", text: "ping " },
        { type: "user", user_id: USER_ID },
      ],
      `ping <@${USER_ID}>`,
    ],
    [
      "enterprise user mention",
      [
        { type: "text", text: "ping " },
        { type: "user", user_id: "W123ABC456" },
      ],
      "ping <@W123ABC456>",
    ],
    [
      "channel reference",
      [
        { type: "text", text: "see " },
        { type: "channel", channel_id: CHANNEL_ID },
      ],
      `see <#${CHANNEL_ID}>`,
    ],
    [
      "user group",
      [
        { type: "text", text: "ping " },
        { type: "usergroup", usergroup_id: USERGROUP_ID },
      ],
      `ping <!subteam^${USERGROUP_ID}>`,
    ],
    [
      "here broadcast",
      [
        { type: "text", text: "heads up " },
        { type: "broadcast", range: "here" },
      ],
      "heads up <!here>",
    ],
    ["channel broadcast", [{ type: "broadcast", range: "channel" }], "<!channel>"],
    ["everyone broadcast", [{ type: "broadcast", range: "everyone" }], "<!everyone>"],
  ];

  for (const [name, elements, expected] of RENDERER_CASES) {
    it(`emits a pingable token for ${name} rich_text`, () => {
      expect(renderer.renderFromBlocks([richTextBlock(elements)])).toBe(expected);
    });
  }

  const CONVERT_CASES: ReadonlyArray<readonly [string, string, string]> = [
    ["user mention", `ping <@${USER_ID}>`, `ping <@${USER_ID}>`],
    ["enterprise user mention", "ping <@W123ABC456>", "ping <@W123ABC456>"],
    ["channel reference", `see <#${CHANNEL_ID}|general>`, `see <#${CHANNEL_ID}>`],
    ["user group", `ping <!subteam^${USERGROUP_ID}|@team>`, `ping <!subteam^${USERGROUP_ID}>`],
    ["here broadcast", "heads up <!here>", "heads up <!here>"],
    ["channel broadcast", "heads up <!channel>", "heads up <!channel>"],
    ["everyone broadcast", "heads up <!everyone>", "heads up <!everyone>"],
  ];

  for (const [name, source, expected] of CONVERT_CASES) {
    it(`keeps ${name} tokens in convert() notification text`, async () => {
      const result = await convert(source);

      expect(result.text).toBe(expected);
    });
  }

  it("keeps the token after a mention resolver writes a user inline", async () => {
    const result = await convert("ping @alice", {
      mentionResolvers: {
        resolveUser: (handle) => (handle === "alice" ? USER_ID : undefined),
      },
    });

    expect(firstSectionInlines(result.blocks)).toContainEqual({
      type: "user",
      user_id: USER_ID,
      style: undefined,
    });
    expect(result.text).toBe(`ping <@${USER_ID}>`);
  });

  it("keeps the token when a markdown block projects the same mention", async () => {
    const result = await convert(`- [x] ping <@${USER_ID}>`, { capabilities: "latest" });

    expect(result.blocks[0]).toEqual({
      type: "markdown",
      text: `- [x] ping <@${USER_ID}>`,
    });
    expect(result.text).toBe(`- [x] ping <@${USER_ID}>`);
  });
});
