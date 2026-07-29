// @vitest-environment node

import { convert } from "slackmark";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

const HOSTILE_MARKDOWN = [
  "**[",
  "```\nunclosed",
  `${"# ".repeat(5)}deep`,
  `${"- ".repeat(20)}item`,
  `| a | b |\n| --- | --- |\n${"| x | y |\n".repeat(100)}`,
  ":wave: :not_a_real_emoji_zzz:",
  "中文 العربية עברית 😀",
  "\u0001\u0002\u0000",
  "> [!CAUTION]\n> boom",
  "![x](data:image/png;base64,xx)",
  "[ref][missing]",
  '```mermaid\npie\n"A" : -1\n```',
  Array.from({ length: 100 }, (_, index) => {
    return `${"  ".repeat(index % 10)}- L${String(index)}`;
  }).join("\n"),
] as const;

describe("core to renderer integration", () => {
  it("server-renders Markdown escapes as literal delimiters", () => {
    const html = renderToString(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: String.raw`\*literal\* \_under\_ **bold** _italic_`,
          },
        ]}
      />,
    );

    expect(html.replaceAll("<!-- -->", "")).toContain(">*literal* _under_ ");
    expect(html).toMatch(/<strong[^>]*>bold<\/strong>/);
    expect(html).toMatch(/<em[^>]*>italic<\/em>/);
    expect(html).not.toContain("\\");
  });

  it("server-renders the core hostile corpus without dropping block types", async () => {
    for (const markdown of HOSTILE_MARKDOWN) {
      const result = await convert(markdown);
      const html = renderToString(<BlockKit data={result.blocks} />);

      expect(html.length).toBeGreaterThan(0);
      expect(html).not.toContain("[object Object]");
      for (const type of new Set<string>(result.blocks.map((block) => block.type))) {
        expect(html).toContain(`data-block-type="${type}"`);
      }
    }
  });

  it("renders deterministically without browser globals", () => {
    expect(typeof window).toBe("undefined");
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
                  timestamp: 1_700_000_000,
                  format: "{date_long_full} {time}",
                },
              ],
            },
          ],
        },
        {
          type: "data_table",
          caption: "Scores",
          rows: [[{ type: "raw_text", text: "Name" }], [{ type: "raw_text", text: "Ada" }]],
        },
        {
          type: "data_visualization",
          title: "Status",
          chart: {
            type: "pie",
            segments: [{ label: "Done", value: 1 }],
          },
        },
      ],
    };

    const first = renderToString(<BlockKit data={data} />);
    const second = renderToString(<BlockKit data={data} />);

    expect(first).toBe(second);
    expect(first).not.toContain("[object Object]");
  });
});
