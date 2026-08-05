// @vitest-environment node

import { convert } from "slackmark";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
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

const MARKDOWN_SOURCE_CONTEXTS = [
  "{{LINK}}",
  "- **list** ![image](https://example.test/image.png)\n  <@LIST> {{LINK}}\n  continuation",
  "> _quote_\n> <@QUOTE> {{LINK}}\n> continuation",
  "> - ~~nested~~\n>   <@NESTED> {{LINK}}\n>   continuation",
  "| left | right |\n| --- | ---: |\n| `code` | <@TABLE> {{LINK}} |",
  "- before `inline code`\n  <@CODE> {{LINK}}\n  continuation",
] as const;
const PROTECTED_LINK_OPENERS = [String.raw`\[`, "&#91;", "&#x5b;", "&lbrack;"] as const;

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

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

  it("keeps protected link openers equivalent across generated SSR documents", () => {
    for (let seed = 0; seed < 128; seed += 1) {
      const label = `label-${String(seed)}`;
      const destination = `https://example.test/${String(seed)}?value=${String(seed * 17)}`;
      const template =
        MARKDOWN_SOURCE_CONTEXTS[seed % MARKDOWN_SOURCE_CONTEXTS.length] ?? "{{LINK}}";
      const escaped = template.replace("{{LINK}}", `\\[${label}](${destination})`);
      const expected = renderToStaticMarkup(
        <BlockKit data={[{ type: "markdown", text: escaped }]} />,
      );

      expect(expected, `seed ${String(seed)} rendered its nested mention`).not.toContain("&lt;@");
      expect(expected, `seed ${String(seed)} auto-linked its protected destination`).not.toContain(
        `href="${destination}"`,
      );
      for (const sourcePrefix of ["", "\uFEFF"]) {
        for (const opener of PROTECTED_LINK_OPENERS) {
          const source = `${sourcePrefix}${template.replace(
            "{{LINK}}",
            `${opener}${label}](${destination})`,
          )}`;
          const actual = renderToStaticMarkup(
            <BlockKit data={[{ type: "markdown", text: source }]} />,
          );

          expect(
            actual,
            `seed ${String(seed)}, BOM ${String(sourcePrefix.length)}, opener ${opener}`,
          ).toBe(expected);
        }
      }
    }
  });

  it("recovers locally across repeated protected brackets in nested documents", () => {
    for (let seed = 0; seed < 128; seed += 1) {
      const opener = PROTECTED_LINK_OPENERS[seed % PROTECTED_LINK_OPENERS.length] ?? "\\[";
      const template =
        MARKDOWN_SOURCE_CONTEXTS[seed % MARKDOWN_SOURCE_CONTEXTS.length] ?? "{{LINK}}";
      const prefix = `${opener}closed-${String(seed)}] `.repeat(1 + (seed % 8));
      const destination = `https://live.example/${String(seed)}`;
      for (const sourcePrefix of ["", "\uFEFF"]) {
        const liveSource = `${sourcePrefix}${template.replace(
          "{{LINK}}",
          `${prefix}label-${String(seed)}](${destination})`,
        )}`;
        const liveHtml = renderToStaticMarkup(
          <BlockKit data={[{ type: "markdown", text: liveSource }]} />,
        );

        expect(liveHtml, `seed ${String(seed)} lost its later autolink`).toContain(
          `href="${destination}"`,
        );
        expect(liveHtml, `seed ${String(seed)} lost its nested mention`).not.toContain("&lt;@");

        const literalDestination = `https://literal.example/${String(seed)}`;
        const literalSource = `${sourcePrefix}${template.replace(
          "{{LINK}}",
          `${prefix}${opener}literal-${String(seed)}](${literalDestination})`,
        )}`;
        const literalHtml = renderToStaticMarkup(
          <BlockKit data={[{ type: "markdown", text: literalSource }]} />,
        );

        expect(
          literalHtml,
          `seed ${String(seed)} linked its nearest protected opener`,
        ).not.toContain(`href="${literalDestination}"`);
      }
    }
  });

  it.each([
    {
      name: "escape-aware closers",
      source: String.raw`**bold \* still bold** _italic \_ still italic_ ~strike \~ still strike~`,
      text: "bold * still bold italic _ still italic strike ~ still strike",
      tags: ["<strong", "<em", "<s"],
    },
    {
      name: "links and escaped link openers",
      source: String.raw`[\*literal\*](https://example.com) \[open](https://example.com)`,
      text: "*literal* [open](https://example.com)",
      tags: ['href="https://example.com"'],
    },
    {
      name: "code spans",
      source: "`code\\` and ``code`\\``",
      text: "code\\ and code`\\",
      tags: ["<code"],
    },
    {
      name: "Slack entities and emoji",
      source: String.raw`<@U123\> <@U789> :wave:`,
      text: "<@U123> @U789 👋",
      tags: ['aria-label=":wave:"', "<span"],
    },
    {
      name: "table pipes",
      source: String.raw`| a \| b | c |
| --- | --- |
| d | e |`,
      text: "a | bcde",
      tags: ["<table", "<th", "<td"],
    },
  ])("server-renders $name without escape loss", ({ source, tags, text }) => {
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(visibleText(html)).toContain(text);
    for (const tag of tags) {
      expect(html).toContain(tag);
    }
    expect(html).not.toContain("<!-- -->");
  });

  it("server-renders encoded Slack syntax literally across NUL normalization", () => {
    const source = "&lt;@U123&gt; &#58;wave&#58; \u0000\\<@U456> \\:wave:";
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(visibleText(html)).toContain("<@U123> :wave: �<@U456> :wave:");
    expect(html).not.toContain('aria-label=":wave:"');
  });

  it("server-renders entity identifiers when fallback labels are empty", () => {
    const source = "<@U123|> <#C123|> <!subteam^S123|> <!date^not-a-number^{date_short}|>";
    const html = renderToStaticMarkup(
      <BlockKit data={[{ text: { text: source, type: "mrkdwn" }, type: "section" }]} />,
    );

    expect(visibleText(html)).toContain("@U123 #C123 @S123 not-a-number");
  });

  it("server-renders normalized table widths and alignment", () => {
    const source = [
      "| none | left | center | right |",
      "| --- | :--- | :---: | ---: |",
      "| short |",
      "| one | two | three | four | discarded |",
    ].join("\n");
    const html = renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: source }]} />);

    expect(html).toContain('style="text-align:left"');
    expect(html).toContain('style="text-align:center"');
    expect(html).toContain('style="text-align:right"');
    expect(html.match(/<td/g)).toHaveLength(8);
    expect(html).not.toContain("discarded");
  });

  it("server-renders named task state and malformed rich-list fallbacks deterministically", () => {
    const data: { readonly blocks: readonly unknown[] } = {
      blocks: [
        {
          type: "markdown",
          text: [
            "7. [x] Parent",
            "",
            "   > **Be**fore",
            "   >",
            "   > Af*ter*",
            "   >",
            "   > - [ ] Child task",
            "8. Follow-up",
            "",
            "| left | right |",
            "| :--- | ---: |",
            "| short |",
          ].join("\n"),
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_list",
              style: "ordered",
              elements: [{ type: "rich_text_section", elements: null }],
            },
          ],
        },
      ],
    };
    const html = renderToStaticMarkup(<BlockKit data={data} />);
    const taskInputs = html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];
    const taskInput = taskInputs[0];
    const childTaskInput = taskInputs[1];

    expect(html).toBe(renderToStaticMarkup(<BlockKit data={data} />));
    expect(html).toContain('start="7"');
    expect(taskInputs).toHaveLength(2);
    expect(taskInput).toContain('aria-label="Parent Before After"');
    expect(taskInput).not.toContain("Child task");
    expect(taskInput).toContain('checked=""');
    expect(taskInput).toContain('disabled=""');
    expect(childTaskInput).toContain('aria-label="Child task"');
    expect(childTaskInput).not.toContain('checked=""');
    expect(childTaskInput).toContain('disabled=""');
    expect(html).toContain('style="text-align:left"');
    expect(html).toContain('style="text-align:right"');
    expect(html.match(/<td/g)).toHaveLength(2);
    expect(html).toContain('data-unhandled-rich-text-container="rich_text_list"');
    expect(html).not.toContain("[object Object]");
  });

  it("server-renders safe names for malformed and future image shapes", () => {
    const inheritedType = Object.assign(Object.create({ type: "future_image" }), {
      alt_text: "Inherited type diagram",
      image_url: "https://example.com/inherited.png",
    });
    const html = renderToStaticMarkup(
      <BlockKit
        data={{
          blocks: [
            {
              type: "image",
              image_url: "https://example.com/unnamed.png",
              alt_text: "",
            },
            {
              type: "future_image",
              image_url: "https://example.com/roadmap.png",
              alt_text: "Roadmap diagram",
            },
            {
              type: "section",
              accessory: {
                type: "next_image",
                image_url: "https://example.com/unknown.png",
                alt_text: { malformed: true },
              },
            },
            {
              type: "image_processing_status",
              alt_text: "Processing status",
              text: "Queued",
            },
            inheritedType,
          ],
        }}
      />,
    );

    expect(html).toContain('alt="Image without description"');
    expect(html).toContain('aria-label="Roadmap diagram"');
    expect(html).toContain(">Roadmap diagram</div>");
    expect(html.match(/aria-label="Image without description"/g)).toHaveLength(1);
    expect(html.match(/role="img"/g)).toHaveLength(2);
    expect(html).not.toContain('alt=""');
    expect(html).not.toContain("Unsupported image");

    const unrelatedTag = /<div[^>]*data-block-type="image_processing_status"[^>]*>/.exec(html)?.[0];
    const inheritedTypeTag = /<div[^>]*data-block-type="unknown"[^>]*>/.exec(html)?.[0];

    expect(unrelatedTag).toContain('role="note"');
    expect(unrelatedTag).not.toContain("aria-label");
    expect(inheritedTypeTag).toContain('role="note"');
    expect(inheritedTypeTag).not.toContain("aria-label");
  });

  it("server-renders a meaningful name for a blank input label", () => {
    const html = renderToStaticMarkup(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "" },
              element: { type: "plain_text_input", action_id: "blank_text" },
            },
          ],
        }}
        surface="modal"
      />,
    );
    const labelId = /<div[^>]*id="([^"]+)"[^>]*>Text input/.exec(html)?.[1];

    expect(labelId).toBeDefined();
    expect(html).toContain(`aria-labelledby="${labelId ?? "missing"}"`);
    expect(html).not.toContain('aria-labelledby=""');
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
