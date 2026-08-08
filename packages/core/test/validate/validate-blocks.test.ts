import { describe, expect, it } from "vitest";

import type { Block, DataVisualizationBlock, RichTextBlock } from "../../src/blocks/types.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

function textSection(text: string): RichTextBlock {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "text", text }],
      },
    ],
  };
}

function linkSection(url: string, text = "link"): RichTextBlock {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "link", url, text }],
      },
    ],
  };
}

function dateSection(url: string): RichTextBlock {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "date", timestamp: 1_700_000_000, format: "{date}", url }],
      },
    ],
  };
}

function pieChart(title: string): DataVisualizationBlock {
  return {
    type: "data_visualization",
    title,
    chart: {
      type: "pie",
      segments: [{ label: "A", value: 1 }],
    },
  };
}

function richBlock(blockId: string): object {
  return {
    type: "rich_text",
    block_id: blockId,
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "text", text: "x" }],
      },
    ],
  };
}

const BLOCK_ID_SURFACES: ReadonlyArray<{
  readonly name: string;
  readonly blocks: (blockId: string) => ReadonlyArray<unknown>;
}> = [
  {
    name: "top-level divider",
    blocks: (blockId) => [{ type: "divider", block_id: blockId }],
  },
  {
    name: "top-level rich text",
    blocks: (blockId) => [richBlock(blockId)],
  },
  {
    name: "container child",
    blocks: (blockId) => [{ type: "container", child_blocks: [richBlock(blockId)] }],
  },
  {
    name: "container rich title",
    blocks: (blockId) => [
      {
        type: "container",
        rich_text_title: richBlock(blockId),
        child_blocks: [],
      },
    ],
  },
  {
    name: "legacy table rich cell",
    blocks: (blockId) => [{ type: "table", rows: [[richBlock(blockId)]] }],
  },
  {
    name: "data table rich cell",
    blocks: (blockId) => [
      {
        type: "data_table",
        caption: "Data",
        rows: [[{ type: "raw_text", text: "H" }], [richBlock(blockId)]],
      },
    ],
  },
];

describe("validateBlocks — rich text link URL schemes", () => {
  it("rejects relative and non-http(s)/mailto link URLs", () => {
    expect(() => validateBlocks([linkSection("/path")])).toThrow(/invalid rich text link URL/);
    expect(() => validateBlocks([linkSection("#frag")])).toThrow(/invalid rich text link URL/);
    expect(() => validateBlocks([linkSection("ftp://example.com/x")])).toThrow(
      /invalid rich text link URL/,
    );
  });

  it("accepts absolute http(s) and mailto link URLs", () => {
    expect(() => validateBlocks([linkSection("https://example.com/x")])).not.toThrow();
    expect(() => validateBlocks([linkSection("http://example.com/x")])).not.toThrow();
    expect(() => validateBlocks([linkSection("mailto:a@example.com")])).not.toThrow();
  });

  it("rejects scheme-prefixed non-absolute links and malformed date URLs", () => {
    expect(() => validateBlocks([linkSection("https:relative")])).toThrow(
      /invalid rich text link URL/u,
    );
    expect(() => validateBlocks([linkSection("mailto:")])).toThrow(/invalid rich text link URL/u);
    expect(() => validateBlocks([dateSection("javascript:alert(1)")])).toThrow(
      /invalid rich text date URL/u,
    );
    expect(() => validateBlocks([dateSection("https://example.com/calendar")])).not.toThrow();
  });

  it("walks quote, list, and preformatted trees for invalid links", () => {
    const quote: RichTextBlock = {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_quote",
          elements: [{ type: "link", url: "/relative", text: "x" }],
        },
      ],
    };
    const list: RichTextBlock = {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_list",
          style: "bullet",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "link", url: "#frag", text: "x" }],
            },
          ],
        },
      ],
    };
    const pre: RichTextBlock = {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_preformatted",
          elements: [{ type: "link", url: "javascript:alert(1)", text: "x" }],
        },
      ],
    };
    expect(() => validateBlocks([quote])).toThrow(/invalid rich text link URL/);
    expect(() => validateBlocks([list])).toThrow(/invalid rich text link URL/);
    expect(() => validateBlocks([pre])).toThrow(/invalid rich text link URL/);
  });
});

describe("validateBlocks — Slack file image boundaries", () => {
  it("rejects relative and non-http renderer image URLs", () => {
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "x", image_url: "/image.png" }]),
    ).toThrow(/image_url invalid/u);
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "x", image_url: "data:image/png;base64,AA" }]),
    ).toThrow(/image_url invalid/u);
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "x", image_url: "https:relative" }]),
    ).toThrow(/image_url invalid/u);
  });

  it("rejects empty file IDs and non-http file URLs", () => {
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "x", slack_file: { id: "" } }]),
    ).toThrow(/slack_file\.id empty/u);
    expect(() =>
      validateBlocks([
        { type: "image", alt_text: "x", slack_file: { url: "ftp://example.com/x.png" } },
      ]),
    ).toThrow(/slack_file\.url invalid/u);
  });

  it("accepts non-empty IDs and absolute HTTPS file URLs", () => {
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "x", slack_file: { id: "F123" } }]),
    ).not.toThrow();
    expect(() =>
      validateBlocks([
        {
          type: "image",
          alt_text: "x",
          slack_file: { url: "https://files.example.com/x.png" },
        },
      ]),
    ).not.toThrow();
  });
});

describe("validateBlocks — empty elements arrays", () => {
  it("rejects empty rich_text.elements", () => {
    const empty: RichTextBlock = { type: "rich_text", elements: [] };
    expect(() => validateBlocks([empty])).toThrow(/rich_text elements empty/);
  });

  it("rejects empty section/list/quote/preformatted elements", () => {
    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_section", elements: [] }],
        },
      ]),
    ).toThrow(/rich_text_section elements empty/);

    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_list", style: "bullet", elements: [] }],
        },
      ]),
    ).toThrow(/rich_text_list elements empty/);

    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_quote", elements: [] }],
        },
      ]),
    ).toThrow(/rich_text_quote elements empty/);

    expect(() =>
      validateBlocks([
        {
          type: "rich_text",
          elements: [{ type: "rich_text_preformatted", elements: [] }],
        },
      ]),
    ).toThrow(/rich_text_preformatted elements empty/);
  });

  it("rejects empty context.elements and accepts a single-element neighbor", () => {
    expect(() => validateBlocks([{ type: "context", elements: [] }])).toThrow(
      /context elements empty/,
    );
    expect(() =>
      validateBlocks([
        {
          type: "context",
          elements: [{ type: "plain_text", text: "ok" }],
        },
      ]),
    ).not.toThrow();
  });

  it("accepts a single-element rich_text_section neighbor", () => {
    expect(() => validateBlocks([textSection("ok")])).not.toThrow();
  });
});

describe("validateBlocks — documented required string minimums", () => {
  it("rejects empty required text at truncation-bearing field boundaries", () => {
    expect(() =>
      validateBlocks([{ type: "header", text: { type: "plain_text", text: "" } }]),
    ).toThrow(/header text empty/);
    expect(() => validateBlocks([{ type: "section", text: { type: "mrkdwn", text: "" } }])).toThrow(
      /section text empty/,
    );
    expect(() =>
      validateBlocks([{ type: "image", alt_text: "", image_url: "https://example.com/image.png" }]),
    ).toThrow(/image alt empty/);
    expect(() =>
      validateBlocks([
        {
          type: "image",
          alt_text: "alt",
          image_url: "https://example.com/image.png",
          title: { type: "plain_text", text: "" },
        },
      ]),
    ).toThrow(/image title empty/);
    expect(() =>
      validateBlocks([{ type: "context", elements: [{ type: "mrkdwn", text: "" }] }]),
    ).toThrow(/context text empty/);
    expect(() => validateBlocks([{ type: "markdown", text: "" }])).toThrow(/markdown text empty/);
    expect(() =>
      validateBlocks([
        {
          type: "data_table",
          caption: "",
          rows: [[{ type: "raw_text", text: "head" }], [{ type: "raw_text", text: "value" }]],
        },
      ]),
    ).toThrow(/data_table caption empty/);
    expect(() => validateBlocks([pieChart("")])).toThrow(/chart title empty/);
    expect(() =>
      validateBlocks([
        {
          type: "data_visualization",
          title: "Chart",
          chart: { type: "pie", segments: [{ label: "", value: 1 }] },
        },
      ]),
    ).toThrow(/pie label empty/);
    expect(() =>
      validateBlocks([
        {
          type: "container",
          title: { type: "plain_text", text: "" },
          child_blocks: [{ type: "divider" }],
        },
      ]),
    ).toThrow(/container title empty/);
  });

  it("does not require optional text fields to be present", () => {
    expect(() =>
      validateBlocks([
        { type: "image", alt_text: "alt", image_url: "https://example.com/image.png" },
        {
          type: "container",
          rich_text_title: textSection("Title"),
          child_blocks: [{ type: "divider" }],
        },
      ]),
    ).not.toThrow();
  });
});

describe("validateBlocks — container child recursion", () => {
  it("rejects oversized headers nested inside containers", () => {
    const blocks: Block[] = [
      {
        type: "container",
        title: { type: "plain_text", text: "Wrap" },
        child_blocks: [
          {
            type: "header",
            text: { type: "plain_text", text: "x".repeat(151) },
          },
        ],
      },
    ];
    expect(() => validateBlocks(blocks)).toThrow(/header text > 150/);
  });

  it("rejects charts smuggled into container children", () => {
    const two: Block[] = [
      {
        type: "container",
        title: { type: "plain_text", text: "Two" },
        child_blocks: [pieChart("one"), pieChart("two")],
      } as unknown as Block,
    ];
    expect(() => validateBlocks(two)).toThrow(/unsupported container child/u);
  });

  it("rejects nested containers safely", () => {
    const nested: Block[] = [
      {
        type: "container",
        title: { type: "plain_text", text: "Outer" },
        child_blocks: [
          {
            type: "container",
            title: { type: "plain_text", text: "Inner" },
            child_blocks: [
              {
                type: "header",
                text: { type: "plain_text", text: "x".repeat(151) },
              },
            ],
          },
        ],
      } as unknown as Block,
    ];
    expect(() => validateBlocks(nested)).toThrow(/unsupported container child/u);
  });

  it("includes nested table chars in the cumulative budget", () => {
    const cell = "y".repeat(5001);
    const nested: Block[] = [
      {
        type: "container",
        title: { type: "plain_text", text: "Tables" },
        child_blocks: [
          {
            type: "table",
            rows: [[{ type: "raw_text", text: cell }], [{ type: "raw_text", text: cell }]],
          },
        ],
      },
    ];
    expect(() => validateBlocks(nested)).toThrow(/table chars .* > 10000/);
  });
});

describe("validateBlocks — table receive contract", () => {
  it("rejects null column settings and empty cell text", () => {
    const rows = [[{ type: "raw_text", text: "value" }]];
    expect(() => validateBlocks([{ type: "table", rows, column_settings: [null] }])).toThrow(
      /column_settings\[0\].*expected object/u,
    );
    expect(() => validateBlocks([{ type: "table", rows, column_settings: [{}] }])).not.toThrow();
    expect(() =>
      validateBlocks([{ type: "table", rows: [[{ type: "raw_text", text: "" }]] }]),
    ).toThrow(/table cell text is empty/u);
  });

  it("accepts finite raw_number cells in table and data_table receive shapes", () => {
    const numeric = { type: "raw_number", value: 42, text: "42" };
    expect(() => validateBlocks([{ type: "table", rows: [[numeric]] }])).not.toThrow();
    expect(() =>
      validateBlocks([
        {
          type: "data_table",
          caption: "Numbers",
          rows: [[{ type: "raw_text", text: "Value" }], [numeric]],
        },
      ]),
    ).not.toThrow();
  });

  it("rejects non-finite raw_number cells in both receive shapes", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const numeric = { type: "raw_number", value, text: String(value) };
      expect(() => validateBlocks([{ type: "table", rows: [[numeric]] }])).toThrow(
        /expected finite number/u,
      );
      expect(() =>
        validateBlocks([
          {
            type: "data_table",
            caption: "Numbers",
            rows: [[{ type: "raw_text", text: "Value" }], [numeric]],
          },
        ]),
      ).toThrow(/expected finite number/u);
    }
  });
});

describe("validateBlocks — exact object fields", () => {
  it("rejects unknown block, composition, and table-cell properties", () => {
    expect(() => validateBlocks([{ type: "divider", unexpected: true }])).toThrow(
      /\$\[0\]\.unexpected.*unsupported property/u,
    );
    expect(() =>
      validateBlocks([
        {
          type: "header",
          text: { type: "plain_text", text: "x", verbatim: true },
        },
      ]),
    ).toThrow(/\$\[0\]\.text\.verbatim.*unsupported property/u);
    expect(() =>
      validateBlocks([
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "x", value: 1 }]],
        },
      ]),
    ).toThrow(/\$\[0\]\.rows\[0\]\[0\]\.value.*unsupported property/u);
  });

  it.each(BLOCK_ID_SURFACES)("$name accepts a 255-character block_id", ({ blocks }) => {
    expect(() => validateBlocks(blocks("x".repeat(255)))).not.toThrow();
  });

  it.each(BLOCK_ID_SURFACES)("$name rejects a 256-character block_id", ({ blocks }) => {
    expect(() => validateBlocks(blocks("x".repeat(256)))).toThrow(/block_id.*block_id > 255/u);
  });
});
