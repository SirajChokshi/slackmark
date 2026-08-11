import { describe, expect, it } from "vitest";
import {
  BlockKitInvariantError,
  assertBlockKitData,
  assertImageElementData,
  assertInteractiveElementData,
  assertRichTextBlockData,
  assertTextObjectData,
  blocksOf,
  parseBlockKitData,
  type RenderableBlock,
} from "../src/index.js";

const MESSAGE_BLOCKS: readonly RenderableBlock[] = [
  {
    type: "actions",
    elements: [
      {
        type: "button",
        action_id: "approve",
        text: { type: "plain_text", text: "Approve" },
      },
    ],
  },
  {
    type: "card",
    title: { type: "mrkdwn", text: "*Card*" },
  },
  {
    type: "carousel",
    elements: [
      {
        type: "card",
        title: { type: "plain_text", text: "First" },
      },
    ],
  },
  {
    type: "container",
    title: { type: "plain_text", text: "Container" },
    child_blocks: [{ type: "divider" }],
  },
  {
    type: "context",
    elements: [{ type: "plain_text", text: "Context" }],
  },
  {
    type: "context_actions",
    elements: [
      {
        type: "icon_button",
        icon: "trash",
        text: { type: "plain_text", text: "Delete" },
        action_id: "delete",
      },
    ],
  },
  {
    type: "data_table",
    caption: "Data",
    rows: [[{ type: "raw_text", text: "Name" }], [{ type: "raw_text", text: "Ada" }]],
  },
  {
    type: "data_visualization",
    title: "Chart",
    chart: {
      type: "pie",
      segments: [{ label: "Done", value: 1 }],
    },
  },
  { type: "divider" },
  { type: "file", external_id: "F-1", source: "remote" },
  {
    type: "header",
    level: 2,
    text: { type: "plain_text", text: "Header" },
  },
  {
    type: "image",
    alt_text: "Example",
    image_url: "https://example.com/image.png",
  },
  { type: "markdown", text: "## Markdown" },
  {
    type: "plan",
    title: "Plan",
    tasks: [
      {
        type: "task_card",
        task_id: "task-1",
        title: "Do it",
        status: "pending",
      },
    ],
  },
  {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "text", text: "Rich" }],
      },
    ],
  },
  {
    type: "section",
    text: { type: "mrkdwn", text: "Section" },
  },
  {
    type: "table",
    rows: [[{ type: "raw_text", text: "Cell" }]],
  },
  {
    type: "task_card",
    task_id: "task-2",
    title: "Think",
    status: "in_progress",
  },
  {
    type: "video",
    alt_text: "Video",
    thumbnail_url: "https://example.com/thumb.png",
    title: { type: "plain_text", text: "Video" },
    video_url: "https://example.com/video",
  },
];

describe("Block Kit invariants", () => {
  it("accepts every supported message block", () => {
    expect(() => {
      assertBlockKitData({ blocks: MESSAGE_BLOCKS }, "message");
    }).not.toThrow();
  });

  it("accepts entity inlines inside rich_text_preformatted (Slack does)", () => {
    const data = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [
                { type: "text", text: "deployed by " },
                { type: "user", user_id: "U123" },
                { type: "channel", channel_id: "C042" },
                { type: "emoji", name: "rocket" },
                { type: "broadcast", range: "here" },
                { type: "date", timestamp: 1392734382, format: "{date_short}" },
              ],
            },
          ],
        },
      ],
    };

    expect(() => {
      assertBlockKitData(data, "message");
    }).not.toThrow();
  });

  it("accepts alert blocks only for modals", () => {
    const data = {
      blocks: [
        {
          type: "alert",
          text: { type: "plain_text", text: "Heads up" },
          level: "warning",
        },
      ],
    };

    expect(() => {
      assertBlockKitData(data, "modal");
    }).not.toThrow();
    expect(() => {
      assertBlockKitData(data, "message");
    }).toThrow(/only legal on modal surfaces/);
  });

  it("rejects input blocks on the message surface", () => {
    const data = {
      blocks: [
        {
          type: "input",
          label: { type: "plain_text", text: "Name" },
          element: { type: "plain_text_input", action_id: "name" },
        },
      ],
    };

    for (const surface of ["modal", "home"] as const) {
      expect(() => {
        assertBlockKitData(data, surface);
      }).not.toThrow();
    }
    expect(() => {
      assertBlockKitData(data, "message");
    }).toThrow(/only legal on modal and home surfaces/);
  });

  it("parses JSON strings and preserves typed blocks", () => {
    const parsed = parseBlockKitData(
      JSON.stringify({
        blocks: [{ type: "section", text: { type: "plain_text", text: "Hello" } }],
      }),
    );

    expect(blocksOf(parsed)[0]?.type).toBe("section");
  });

  it("keeps blocksOf assigning from readonly arrays and payloads", () => {
    const blocks: readonly RenderableBlock[] = [{ type: "divider" }];
    const payload = { blocks };
    const fromArray: readonly RenderableBlock[] = blocksOf(blocks);
    const fromPayload: readonly RenderableBlock[] = blocksOf(payload);
    expect(fromArray).toEqual(blocks);
    expect(fromPayload).toEqual(blocks);
  });

  it("keeps public assert*Data default paths", () => {
    expect(() => {
      assertTextObjectData({ type: "plain_text", text: "Hi" });
    }).not.toThrow();
    expect(() => {
      assertImageElementData({
        type: "image",
        alt_text: "Example",
        image_url: "https://example.com/image.png",
      });
    }).not.toThrow();
    expect(() => {
      assertInteractiveElementData({ type: "plain_text_input" });
    }).not.toThrow();
    expect(() => {
      assertRichTextBlockData({
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [{ type: "text", text: "Rich" }],
          },
        ],
      });
    }).not.toThrow();

    for (const [assertFn, expectedPath] of [
      [assertTextObjectData, "text"],
      [assertImageElementData, "element"],
      [assertInteractiveElementData, "element"],
      [assertRichTextBlockData, "block"],
    ] as const) {
      try {
        assertFn(null);
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(BlockKitInvariantError);
        if (error instanceof BlockKitInvariantError) {
          expect(error.path).toBe(expectedPath);
          expect(error.code).toBe("invalid_type");
        }
      }
    }
  });

  it("reports malformed JSON with a stable code and path", () => {
    try {
      parseBlockKitData("{");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BlockKitInvariantError);
      if (error instanceof BlockKitInvariantError) {
        expect(error.code).toBe("invalid_json");
        expect(error.path).toBe("data");
        expect(error.message).toBe("data: expected valid JSON");
      }
    }
  });

  it("rejects duplicate block IDs", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          { type: "divider", block_id: "same" },
          { type: "divider", block_id: "same" },
        ],
      });
    }).toThrow(/already used/);
  });

  it("rejects structurally incomplete sections", () => {
    expect(() => {
      assertBlockKitData({ blocks: [{ type: "section" }] });
    }).toThrow(/requires text or fields/);
  });

  it("reports real JSON paths for top-level block arrays", () => {
    try {
      assertBlockKitData([{ type: "section" }]);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BlockKitInvariantError);
      if (error instanceof BlockKitInvariantError) {
        expect(error.path).toBe("data[0]");
      }
    }
  });

  it("rejects ragged data tables and rich-text headers", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          {
            type: "data_table",
            caption: "Bad",
            rows: [
              [
                {
                  type: "rich_text",
                  elements: [
                    {
                      type: "rich_text_section",
                      elements: [{ type: "text", text: "Header" }],
                    },
                  ],
                },
              ],
              [
                { type: "raw_text", text: "A" },
                { type: "raw_text", text: "B" },
              ],
            ],
          },
        ],
      });
    }).toThrow(/rich_text is not legal in this row/);
  });

  it("rejects chart points outside declared axis categories", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          {
            type: "data_visualization",
            title: "Bad chart",
            chart: {
              type: "line",
              axis_config: { categories: ["Jan"] },
              series: [{ name: "Revenue", data: [{ label: "Feb", value: 10 }] }],
            },
          },
        ],
      });
    }).toThrow(/must match an axis category/);
  });

  it("requires exactly one chart point per axis category", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          {
            type: "data_visualization",
            title: "Incomplete chart",
            chart: {
              type: "line",
              axis_config: { categories: ["Jan", "Feb"] },
              series: [{ name: "Revenue", data: [{ label: "Jan", value: 10 }] }],
            },
          },
        ],
      });
    }).toThrow(/exactly one point per axis category/);
  });

  it("rejects cards with conflicting icon sources", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          {
            type: "card",
            title: { type: "plain_text", text: "Card" },
            icon: {
              type: "image",
              alt_text: "Icon",
              image_url: "https://example.com/icon.png",
            },
            slack_icon: { type: "icon", name: "rocket" },
          },
        ],
      });
    }).toThrow(/mutually exclusive/);
  });

  it("rejects illegal container children", () => {
    expect(() => {
      assertBlockKitData({
        blocks: [
          {
            type: "container",
            title: { type: "plain_text", text: "Container" },
            child_blocks: [{ type: "markdown", text: "Not legal here" }],
          },
        ],
      });
    }).toThrow(/not legal inside a container/);
  });
});
