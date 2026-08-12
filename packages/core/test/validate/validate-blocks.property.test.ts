import { describe, expect, it } from "vitest";

import type { Block } from "../../src/blocks/types.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

describe("validateBlocks structural contract", () => {
  it("accepts every block shape and optional field in its documented context", () => {
    const blocks = completeValidBlocks();

    expect(validateBlocks(blocks)).toBe(blocks);
  });

  it.each([
    [
      "integral header levels",
      [{ type: "header", text: { type: "plain_text", text: "x" }, level: 1.5 }],
      /level: expected integer/u,
    ],
    ["string block IDs", [{ type: "divider", block_id: 42 }], /block_id: expected string/u],
    [
      "rich list styles",
      [
        {
          type: "rich_text",
          elements: [{ type: "rich_text_list", style: "roman", elements: [richSection()] }],
        },
      ],
      /style: unsupported value/u,
    ],
    [
      "preformatted inline types",
      [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [{ type: "emoji", name: "wave" }],
            },
          ],
        },
      ],
      /unsupported preformatted inline/u,
    ],
    [
      "boolean rich-text style fields",
      [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "x", style: { bold: "yes" } }],
            },
          ],
        },
      ],
      /bold: expected boolean/u,
    ],
    [
      "container widths",
      [{ type: "container", child_blocks: [{ type: "divider" }], width: "huge" }],
      /width: unsupported value/u,
    ],
    [
      "container booleans",
      [{ type: "container", child_blocks: [{ type: "divider" }], is_collapsible: 1 }],
      /is_collapsible: expected boolean/u,
    ],
    [
      "empty container children",
      [{ type: "container", child_blocks: [] }],
      /container children empty/u,
    ],
    [
      "negative-zero numbers",
      [{ type: "table", rows: [[{ type: "raw_number", value: -0, text: "-0" }]] }],
      /expected finite number/u,
    ],
    [
      "plain-text flags",
      [{ type: "header", text: { type: "plain_text", text: "x", emoji: "yes" } }],
      /emoji: expected boolean/u,
    ],
    [
      "mrkdwn flags",
      [{ type: "section", text: { type: "mrkdwn", text: "x", verbatim: "yes" } }],
      /verbatim: expected boolean/u,
    ],
    [
      "list presentation integers",
      [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "bullet",
              indent: 1.5,
              elements: [richSection()],
            },
          ],
        },
      ],
      /indent: expected integer/u,
    ],
    [
      "table column alignment",
      [
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "x" }]],
          column_settings: [{ align: "justify" }],
        },
      ],
      /align: unsupported value/u,
    ],
    [
      "table wrapping flags",
      [
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "x" }]],
          column_settings: [{ is_wrapped: "yes" }],
        },
      ],
      /is_wrapped: expected boolean/u,
    ],
    [
      "data-table integer options",
      [
        {
          type: "data_table",
          caption: "x",
          rows: [[{ type: "raw_text", text: "x" }]],
          page_size: 1.5,
        },
      ],
      /page_size: expected integer/u,
    ],
    [
      "date timestamps",
      [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "date", timestamp: 1.5, format: "{date}" }],
            },
          ],
        },
      ],
      /timestamp: expected integer/u,
    ],
    [
      "context image fields",
      [
        {
          type: "context",
          elements: [{ type: "image", image_url: "https://e.test/x.png", alt_text: 1 }],
        },
      ],
      /alt_text: expected string/u,
    ],
  ])("rejects malformed %s", (_name, blocks, expected) => {
    expect(() => validateBlocks(blocks)).toThrow(expected);
  });

  it("stops before traversing oversized collections and illegal container children", () => {
    let oversizedReads = 0;
    const elements: unknown[] = Array.from({ length: 11 });
    Object.defineProperty(elements, "0", {
      enumerable: true,
      get: () => {
        oversizedReads += 1;
        return { type: "plain_text", text: "unreachable" };
      },
    });
    expect(() => validateBlocks([{ type: "context", elements }])).toThrow(/context elements > 10/u);
    expect(oversizedReads).toBe(0);

    let illegalReads = 0;
    const illegalChild = { type: "data_visualization" };
    Object.defineProperty(illegalChild, "title", {
      enumerable: true,
      get: () => {
        illegalReads += 1;
        return "unreachable";
      },
    });
    expect(() => validateBlocks([{ type: "container", child_blocks: [illegalChild] }])).toThrow(
      /unsupported container child/u,
    );
    expect(illegalReads).toBe(0);
  });

  it("bounds work across broad shared DAGs", () => {
    const sharedSection = richSection();
    const blocks = Array.from({ length: 50 }, () => ({
      type: "rich_text",
      elements: Array.from({ length: 1_000 }, () => sharedSection),
    }));

    const error = captureValidationError(blocks);
    expect(error.message).toMatch(/validation work budget exceeded/u);
    expect(error.message.length).toBeLessThanOrEqual(8_192);
  });

  it("bounds distinct nodes and diagnostic amplification", () => {
    const blocks = Array.from({ length: 5 }, () => ({
      type: "rich_text",
      elements: Array.from({ length: 1_000 }, (_, index) => ({
        type: "rich_text_section",
        elements: [{ type: "text", text: String(index) }],
      })),
    }));
    expect(captureValidationError(blocks).message).toMatch(/validation node budget exceeded/u);

    const malformed = [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: Array.from({ length: 1_000 }, () => ({
              type: "link",
              url: "javascript:alert(1)",
            })),
          },
        ],
      },
    ];
    const issueError = captureValidationError(malformed);
    expect(issueError.message).toContain("additional validation issues omitted");
    expect(issueError.message.length).toBeLessThanOrEqual(8_192);
  });

  it("reports accessors and hostile proxies explicitly without a generic fallback", () => {
    const accessor = { type: "divider" };
    Object.defineProperty(accessor, "block_id", {
      enumerable: true,
      get: () => {
        throw new Error("must not run");
      },
    });
    const accessorError = captureValidationError([accessor]);
    expect(accessorError.message).toMatch(/block_id: accessor properties are not supported/u);
    expect(accessorError.message).not.toContain("block data could not be inspected safely");

    const hostile = new Proxy(
      { type: "divider" },
      {
        getOwnPropertyDescriptor: () => {
          throw new Error("hostile descriptor");
        },
      },
    );
    const proxyError = captureValidationError([hostile]);
    expect(proxyError.message).toMatch(/property descriptor could not be read/u);
    expect(proxyError.message).not.toContain("block data could not be inspected safely");

    const revoked = Proxy.revocable({ type: "divider" }, {});
    revoked.revoke();
    const revokedError = captureValidationError([revoked.proxy]);
    expect(revokedError.message).toMatch(/value could not be inspected/u);
    expect(revokedError.message).not.toContain("block data could not be inspected safely");
  });
});

function completeValidBlocks(): Block[] {
  return [
    {
      type: "rich_text",
      block_id: "rich",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            {
              type: "text",
              text: "text",
              style: { bold: true, italic: false, strike: true, code: false, underline: true },
            },
            {
              type: "link",
              url: "https://e.test/link",
              text: "link",
              style: { bold: true },
            },
            { type: "emoji", name: "wave", unicode: "1f44b" },
            { type: "user", user_id: "U123", style: { italic: true } },
            { type: "channel", channel_id: "C123", style: { strike: true } },
            { type: "usergroup", usergroup_id: "S123", style: { code: true } },
            { type: "broadcast", range: "here", style: { underline: true } },
            {
              type: "date",
              timestamp: 1_700_000_000,
              format: "{date}",
              url: "https://e.test/date",
              fallback: "date",
              style: { bold: true },
            },
          ],
        },
        {
          type: "rich_text_quote",
          border: 1,
          elements: [{ type: "text", text: "quote" }],
        },
        {
          type: "rich_text_preformatted",
          border: 0,
          language: "ts",
          elements: [
            { type: "text", text: "const x = 1;" },
            { type: "link", url: "https://e.test/code" },
          ],
        },
        {
          type: "rich_text_list",
          style: "ordered",
          indent: 1,
          offset: 2,
          border: 0,
          elements: [richSection()],
        },
      ],
    },
    {
      type: "header",
      block_id: "header",
      text: { type: "plain_text", text: "Header", emoji: true },
      level: 4,
    },
    { type: "divider", block_id: "divider" },
    {
      type: "section",
      block_id: "section",
      text: { type: "mrkdwn", text: "*section*", verbatim: true },
      fields: [{ type: "plain_text", text: "field", emoji: false }],
    },
    {
      type: "image",
      block_id: "image-url",
      image_url: "https://e.test/image.png",
      alt_text: "image",
      title: { type: "plain_text", text: "title", emoji: true },
    },
    {
      type: "image",
      block_id: "image-file",
      slack_file: { id: "F123" },
      alt_text: "file",
    },
    {
      type: "context",
      block_id: "context",
      elements: [
        { type: "plain_text", text: "plain", emoji: true },
        { type: "mrkdwn", text: "*markdown*", verbatim: false },
        { type: "image", image_url: "https://e.test/context.png", alt_text: "context" },
      ],
    },
    { type: "markdown", block_id: "markdown", text: "**markdown**" },
    {
      type: "table",
      block_id: "table",
      rows: [
        [
          { type: "raw_text", text: "text" },
          { type: "raw_number", value: 1.5, text: "1.5" },
          { type: "rich_text", elements: [richSection()] },
        ],
      ],
      column_settings: [
        { align: "left", is_wrapped: true },
        {},
        { align: "right", is_wrapped: false },
      ],
    },
    {
      type: "data_table",
      block_id: "data-table",
      caption: "caption",
      rows: [
        [{ type: "raw_text", text: "text" }],
        [{ type: "raw_number", value: 1.5, text: "1.5" }],
      ],
      page_size: 5,
      row_header_column_index: 0,
    },
    {
      type: "data_visualization",
      block_id: "pie",
      title: "Pie",
      chart: { type: "pie", segments: [{ label: "A", value: 1 }] },
    },
    {
      type: "data_visualization",
      block_id: "line",
      title: "Line",
      chart: {
        type: "line",
        axis_config: { categories: ["A"], x_label: "x", y_label: "y" },
        series: [{ name: "Series", data: [{ label: "A", value: 1 }] }],
      },
    },
    {
      type: "container",
      block_id: "container",
      title: { type: "plain_text", text: "title", emoji: true },
      rich_text_title: { type: "rich_text", elements: [richSection()] },
      subtitle: { type: "plain_text", text: "subtitle", emoji: false },
      child_blocks: [{ type: "divider", block_id: "child" }],
      width: "wide",
      is_collapsible: true,
      default_collapsed: false,
      has_header_divider: true,
    },
  ];
}

function richSection(): {
  readonly type: "rich_text_section";
  readonly elements: readonly [{ readonly type: "text"; readonly text: "item" }];
} {
  return {
    type: "rich_text_section",
    elements: [{ type: "text", text: "item" }],
  };
}

function captureValidationError(value: unknown): Error {
  try {
    validateBlocks(value);
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
    throw new Error("validateBlocks threw a non-Error");
  }
  throw new Error("Expected validateBlocks to reject malformed input");
}
