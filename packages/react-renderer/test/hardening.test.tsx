import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlockKit, tokenizeMrkdwn } from "../src/index.js";

describe("renderer hardening", () => {
  it("renders every incomplete known block shell without throwing", () => {
    const blockTypes = [
      "actions",
      "alert",
      "card",
      "carousel",
      "container",
      "context",
      "context_actions",
      "data_table",
      "data_visualization",
      "divider",
      "file",
      "header",
      "image",
      "input",
      "markdown",
      "plan",
      "rich_text",
      "section",
      "table",
      "task_card",
      "video",
    ] as const;

    for (const type of blockTypes) {
      const html = renderToString(<BlockKit data={{ blocks: [{ type }] }} />);
      expect(html).toContain(`data-block-type="${type}"`);
    }
  });

  it("degrades malformed nested values without throwing", () => {
    const data = {
      blocks: [
        { type: "actions", elements: [null] },
        { type: "card", actions: [null] },
        { type: "carousel", elements: [null] },
        { type: "container", child_blocks: [null] },
        { type: "context", elements: [null] },
        {
          type: "context_actions",
          elements: [
            null,
            {
              type: "feedback_buttons",
              positive_button: {},
              negative_button: {},
            },
          ],
        },
        { type: "input", element: null, label: null },
        {
          type: "plan",
          tasks: [null],
        },
        {
          type: "rich_text",
          elements: [{ type: "rich_text_section" }],
        },
        {
          type: "section",
          accessory: null,
          fields: [null],
        },
        {
          type: "table",
          rows: [[null]],
        },
        {
          type: "task_card",
          sources: [null],
        },
      ],
    };

    const html = renderToString(<BlockKit data={data} />);

    expect(html).toContain("data-unhandled-element");
    expect(html).toContain("data-unhandled-block");
    expect(html).toContain("data-unhandled-rich-text-container");
    expect(html).not.toContain("[object Object]");
  });

  it("degrades unknown blocks and rich-text elements without throwing", () => {
    const data = {
      blocks: [
        { type: "future_block", payload: { nested: true } },
        { type: "section" },
        {
          type: "section",
          text: { type: "plain_text", text: "Known content" },
          accessory: { type: "future_accessory", text: "Future control" },
        },
        {
          type: "rich_text",
          elements: [
            { type: "future_container", payload: { nested: true } },
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "future_inline",
                  text: "Preserved fallback",
                  payload: { nested: true },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToString(<BlockKit data={data} />);

    expect(html).toContain('data-block-type="future_block"');
    expect(html).toContain('data-unhandled-rich-text-container="future_container"');
    expect(html).toContain('data-unhandled-rich-text-element="future_inline"');
    expect(html).toContain('data-unhandled-element="future_accessory"');
    expect(html).toContain("Preserved fallback");
    expect(html).not.toContain("[object Object]");
  });

  it("renders every block type in the core contract", () => {
    const coreTypes = [
      "rich_text",
      "header",
      "divider",
      "section",
      "image",
      "context",
      "markdown",
      "table",
      "data_table",
      "data_visualization",
      "container",
    ] as const;
    const data = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "Rich" }],
            },
          ],
        },
        { type: "header", text: { type: "plain_text", text: "Header" } },
        { type: "divider" },
        { type: "section", text: { type: "mrkdwn", text: "Section" } },
        {
          type: "image",
          image_url: "https://example.com/image.png",
          alt_text: "Image",
        },
        {
          type: "context",
          elements: [{ type: "plain_text", text: "Context" }],
        },
        { type: "markdown", text: "**Markdown**" },
        { type: "table", rows: [[{ type: "raw_text", text: "Table" }]] },
        {
          type: "data_table",
          caption: "Data",
          rows: [[{ type: "raw_text", text: "Name" }], [{ type: "raw_text", text: "Ada" }]],
        },
        {
          type: "data_visualization",
          title: "Chart",
          chart: { type: "pie", segments: [{ label: "Done", value: 1 }] },
        },
        {
          type: "container",
          title: { type: "plain_text", text: "Container" },
          child_blocks: [
            {
              type: "section",
              text: { type: "plain_text", text: "Nested section" },
            },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);
    const renderedTypes = new Set(
      Array.from(container.querySelectorAll<HTMLElement>("[data-block-type]"), (node) => {
        return node.dataset["blockType"];
      }),
    );

    for (const type of coreTypes) {
      expect(renderedTypes.has(type)).toBe(true);
    }
  });

  it("shows a fallback for illegal container child blocks", () => {
    const data = {
      blocks: [
        {
          type: "container",
          title: { type: "plain_text", text: "Container" },
          child_blocks: [{ type: "markdown", text: "Illegal nested markdown" }],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    const fallback = container.querySelector('[data-unhandled-block][data-block-type="markdown"]');
    expect(fallback).toBeTruthy();
    expect(fallback?.textContent).toBe("Illegal nested markdown");
  });

  it("bounds absurd values and renders empty collections safely", () => {
    const rows = Array.from({ length: 100 }, (_, index) => [
      { type: "raw_text", text: index === 0 ? "Header" : `Row ${String(index)}` },
    ]);
    const data = {
      blocks: [
        {
          type: "header",
          level: 40,
          text: { type: "plain_text", text: "Bounded heading" },
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "ordered",
              indent: 40,
              offset: 2,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Third item" }],
                },
              ],
            },
          ],
        },
        { type: "table", rows },
        { type: "data_table", caption: "Empty data", rows: [] },
        {
          type: "data_visualization",
          title: "Empty pie",
          chart: { type: "pie", segments: [] },
        },
      ],
    };

    render(<BlockKit data={data} />);

    expect(screen.getByRole("heading", { level: 4, name: "Bounded heading" })).toBeTruthy();
    expect(screen.getByRole("list").getAttribute("data-indent")).toBe("8");
    expect(screen.getByRole("list").getAttribute("start")).toBe("3");
    expect(screen.getByRole("img", { name: "Empty pie: no chart data" })).toBeTruthy();
    expect(screen.getByText("Row 99")).toBeTruthy();
  });

  it("uses semantic headings, images, tables, and lists", () => {
    const data = {
      blocks: [
        {
          type: "header",
          level: 3,
          text: { type: "plain_text", text: "Semantics" },
        },
        {
          type: "image",
          alt_text: "Uploaded diagram",
          slack_file: { id: "F123" },
        },
        {
          type: "table",
          rows: [[{ type: "raw_text", text: "Name" }], [{ type: "raw_text", text: "Ada" }]],
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Item" }],
                },
              ],
            },
          ],
        },
      ],
    };

    render(<BlockKit data={data} />);

    expect(screen.getByRole("heading", { level: 3, name: "Semantics" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Uploaded diagram" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Ada" })).toBeTruthy();
    expect(screen.getByRole("list").tagName).toBe("UL");
  });

  it("renders mrkdwn entities, nested styles, links, and emoji", () => {
    const data = {
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*bold _italic ~strike `code`~_* &amp; &lt;tag&gt; <https://example.com?a=1&amp;b=2|A &amp; B> :wave:",
          },
        },
      ],
    };

    render(<BlockKit data={data} />);

    const code = screen.getByText("code");
    expect(code.tagName).toBe("CODE");
    expect(code.closest("s")).toBeTruthy();
    expect(code.closest("em")).toBeTruthy();
    expect(code.closest("strong")).toBeTruthy();
    expect(screen.getByText("& <tag>")).toBeTruthy();
    expect(screen.getByRole("link", { name: "A & B" }).getAttribute("href")).toBe(
      "https://example.com?a=1&b=2",
    );
    expect(screen.getByRole("img", { name: ":wave:" }).textContent).toBe("👋");
  });

  it("filters data_table without throwing on malformed cells", () => {
    const data = {
      blocks: [
        {
          type: "data_table",
          caption: "Mixed",
          rows: [
            [{ type: "raw_text", text: "Name" }],
            [{ type: "raw_text", text: 42 }],
            [{ type: "raw_number", value: null }],
            [{ type: "rich_text" }],
            [{ type: "raw_text", text: "Ada" }],
          ],
        },
      ],
    };

    render(<BlockKit data={data} />);

    const filter = screen.getByRole("textbox", { name: /filter/i });
    fireEvent.change(filter, { target: { value: "ada" } });

    expect(screen.getByText("Ada")).toBeTruthy();
  });

  it("keeps fallback markup explicit across interactive, context-action, and chart sites", () => {
    const data = {
      blocks: [
        {
          type: "actions",
          elements: [{ type: "future_control", payload: { nested: true } }],
        },
        {
          type: "context_actions",
          elements: [
            { type: "future_control", payload: { nested: true } },
            {
              type: "feedback_buttons",
              action_id: "fb",
              positive_button: { text: { type: "plain_text", text: "Good" }, value: "up" },
              negative_button: { text: { type: "plain_text", text: "Bad" }, value: "down" },
            },
          ],
        },
        { type: "context_actions", elements: null },
        {
          type: "data_visualization",
          title: "Future chart",
          chart: { type: "scatter", points: [{ x: 1, y: 2 }] },
        },
      ],
    };

    const html = renderToStaticMarkup(<BlockKit data={data} />);

    // Exact opening tags lock wrapper semantics and the absence of fallback ARIA/roles.
    // The backreferences prove every site keeps the same StyleX chrome.
    expect(html).toMatch(
      /<span class="([^"]+)" data-style-src="([^"]+)" data-unhandled-element="future_control">Unsupported Block Kit element: future_control<\/span>[\s\S]*<div class="\1" data-style-src="\2" data-unhandled-element="future_control">Unsupported context action: future_control<\/div>[\s\S]*<div class="\1" data-style-src="\2" data-unhandled-element="context_actions">Unsupported context actions block: context_actions<\/div>[\s\S]*<div class="\1" data-style-src="\2" data-unhandled-chart-type="scatter">Unsupported chart: scatter<\/div>/,
    );
    expect(html).toContain('aria-label="Good"');
    expect(html).toContain('aria-label="Bad"');
  });

  it("shows the rich-text fallback for unknown preformatted children", () => {
    const data = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [
                { type: "text", text: "const x = 1;" },
                { type: "future_inline", payload: { nested: true } },
              ],
            },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    const pre = container.querySelector("pre");
    expect(pre?.textContent).toContain("const x = 1;");
    const unhandled = pre?.querySelector('[data-unhandled-rich-text-element="future_inline"]');
    expect(unhandled).toBeTruthy();
    expect(unhandled?.textContent?.length ?? 0).toBeGreaterThan(0);
  });

  it("degrades unknown context elements instead of rendering empty output", () => {
    const data = {
      blocks: [
        {
          type: "context",
          elements: [
            { type: "future_meta", payload: { nested: true } },
            { type: "plain_text" },
            { type: "plain_text", text: "Known context" },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    const unknownType = container.querySelector('[data-unhandled-element="future_meta"]');
    expect(unknownType).toBeTruthy();
    expect(unknownType?.textContent?.length ?? 0).toBeGreaterThan(0);
    const missingText = container.querySelector('[data-unhandled-element="plain_text"]');
    expect(missingText).toBeTruthy();
    expect(screen.getByText("Known context")).toBeTruthy();
  });

  it("degrades malformed interactive leaves but renders over-limit ones", () => {
    // 100 chars exceeds Slack's 75-char button label limit; render-path
    // guards are structural only, so the button must still render. Strict
    // limits stay in the standalone validation API.
    const longLabel = "x".repeat(100);
    const data = {
      blocks: [
        {
          type: "actions",
          elements: [
            { type: "button" },
            { type: "button", text: { type: "plain_text", text: longLabel } },
            { type: "checkboxes", options: [{ value: "missing-text" }] },
            { type: "static_select", options: [null] },
            { type: "datepicker", initial_date: 20260721 },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    expect(screen.getByRole("button", { name: longLabel })).toBeTruthy();
    expect(container.querySelectorAll('[data-unhandled-element="button"]')).toHaveLength(1);
    expect(container.querySelector('[data-unhandled-element="checkboxes"]')).toBeTruthy();
    expect(container.querySelector('[data-unhandled-element="static_select"]')).toBeTruthy();
    expect(container.querySelector('[data-unhandled-element="datepicker"]')).toBeTruthy();
  });

  it("ignores malformed fields the element type never renders", () => {
    const option = { text: { type: "plain_text", text: "Alpha" }, value: "alpha" };
    const data = {
      blocks: [
        {
          type: "actions",
          elements: [
            // Guards gate only what each type's render branch dereferences:
            // a static_select never reads initial_user, checkboxes never read
            // initial_option, and a plain_text_input never reads initial_date.
            {
              type: "static_select",
              placeholder: { type: "plain_text", text: "Pick one" },
              options: [option],
              initial_user: 42,
            },
            { type: "checkboxes", options: [option], initial_option: 42 },
            { type: "plain_text_input", initial_date: 20260721 },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    expect(container.querySelector("[data-unhandled-element]")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Pick one" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeTruthy();
    expect(screen.getByRole("textbox")).toBeTruthy();
  });

  it("shows a neutral fallback for malformed pie chart segments", () => {
    const data = {
      blocks: [
        {
          type: "data_visualization",
          title: "Malformed pie",
          chart: { type: "pie", segments: [null] },
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    const unhandled = container.querySelector('[data-unhandled-chart-type="pie"]');
    expect(unhandled).toBeTruthy();
    expect(screen.getByText("Malformed pie")).toBeTruthy();
  });

  it("shows a neutral fallback for malformed Cartesian chart series", () => {
    const data = {
      blocks: [
        {
          type: "data_visualization",
          title: "Malformed bars",
          chart: {
            type: "bar",
            axis_config: { categories: ["January"] },
            series: [{ name: "Revenue" }],
          },
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    const unhandled = container.querySelector('[data-unhandled-chart-type="bar"]');
    expect(unhandled).toBeTruthy();
    expect(screen.getByText("Malformed bars")).toBeTruthy();
  });

  it("renders a visible heading fallback when header text is missing", () => {
    render(<BlockKit data={{ blocks: [{ type: "header" }] }} />);

    expect(screen.getByRole("heading", { name: "Unsupported header: header" })).toBeTruthy();
  });

  it("keeps colon-separated times and ratios literal while honoring delimited shortcodes", () => {
    const data = {
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "meet at 12:30:45, odds 1:2:3, score a:b:c — ship it :100: :+1:",
          },
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    expect(container.textContent).toContain("meet at 12:30:45, odds 1:2:3, score a:b:c");
    const emojis = screen.getAllByRole("img");
    expect(emojis).toHaveLength(2);
    expect(screen.getByRole("img", { name: ":100:" }).textContent).toBe("💯");
    expect(screen.getByRole("img", { name: ":+1:" }).textContent).toBe("👍");
  });

  it("formats rich-text dates, emoji, borders, and list variants", () => {
    const timestamp = Date.UTC(2020, 0, 2, 3, 4, 5) / 1000;
    const data = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "date",
                  timestamp,
                  format: "Posted {date_num} at {time_secs}",
                },
                { type: "text", text: "\nline two" },
                { type: "emoji", name: "rocket" },
                { type: "emoji", name: "workspace_custom" },
                { type: "emoji", name: "workspace_invalid", unicode: "1f44dzz" },
                {
                  type: "link",
                  url: "HTTPS://example.com",
                  text: "Styled link",
                  style: { bold: true, italic: true },
                },
                {
                  type: "date",
                  timestamp,
                  format: "{ago}",
                  fallback: "some time ago",
                },
              ],
            },
            {
              type: "rich_text_quote",
              border: 1,
              elements: [{ type: "text", text: "Quoted" }],
            },
            {
              type: "rich_text_preformatted",
              border: 1,
              language: "ts",
              elements: [{ type: "text", text: "const value = 1;" }],
            },
            {
              type: "rich_text_list",
              border: 1,
              indent: 0,
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "First level" }],
                },
              ],
            },
            {
              type: "rich_text_list",
              indent: 1,
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Second level" }],
                },
              ],
            },
          ],
        },
      ],
    };

    const { container } = render(<BlockKit data={data} />);

    expect(screen.getByText(/Posted 2020-01-02 at 03:04:05/)).toBeTruthy();
    expect(container.textContent).toContain("some time ago");
    expect(screen.getByRole("img", { name: ":rocket:" }).textContent).toBe("🚀");
    expect(screen.getByRole("img", { name: ":workspace_custom:" }).textContent).toBe(
      ":workspace_custom:",
    );
    expect(screen.getByRole("img", { name: ":workspace_invalid:" }).textContent).toBe(
      ":workspace_invalid:",
    );
    const link = screen.getByRole("link", { name: "Styled link" });
    expect(link.querySelector("em strong")).toBeTruthy();
    expect(container.querySelector("blockquote")?.getAttribute("data-border")).toBe("1");
    expect(container.querySelector("pre")?.getAttribute("data-language")).toBe("ts");
    const lists = screen.getAllByRole("list");
    expect(lists[0]?.className).not.toBe(lists[1]?.className);
    expect(lists[0]?.getAttribute("data-border")).toBe("1");
  });

  it("snapshots the mrkdwn token contract", () => {
    expect(
      tokenizeMrkdwn(
        "*bold _italic ~strike `code`~_* &amp; &lt;tag&gt; <https://example.com?a=1&amp;b=2|A &amp; B> :wave:",
      ),
    ).toMatchInlineSnapshot(`
      [
        {
          "children": [
            {
              "kind": "text",
              "value": "bold ",
            },
            {
              "children": [
                {
                  "kind": "text",
                  "value": "italic ",
                },
                {
                  "children": [
                    {
                      "kind": "text",
                      "value": "strike ",
                    },
                    {
                      "kind": "code",
                      "value": "code",
                    },
                  ],
                  "kind": "strike",
                },
              ],
              "kind": "italic",
            },
          ],
          "kind": "bold",
        },
        {
          "kind": "text",
          "value": " & <tag> ",
        },
        {
          "href": "https://example.com?a=1&b=2",
          "kind": "link",
          "label": "A & B",
        },
        {
          "kind": "text",
          "value": " ",
        },
        {
          "kind": "emoji",
          "name": "wave",
        },
      ]
    `);
  });
});
