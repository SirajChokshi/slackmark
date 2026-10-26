import { fireEvent, render, screen } from "@testing-library/react";
import { convert } from "slackmark";
import { describe, expect, it } from "vitest";
import {
  Block,
  BlockKit,
  BlockKitProvider,
  SectionBlock,
  useBlockKitContext,
  type BlockKitAction,
  type BlockKitData,
  type BlockKitResolvers,
  type BlockKitTheme,
} from "../src/index.js";

describe("<BlockKit />", () => {
  it("renders the converter's deeply readonly output directly", async () => {
    const result = await convert("# Release **ready**\n\n- Build\n- Ship");

    render(<BlockKit data={result.blocks} />);

    expect(screen.getByText("Release ready")).toBeTruthy();
    expect(screen.getByText("Build")).toBeTruthy();
    expect(screen.getByText("Ship")).toBeTruthy();
  });

  it("keeps markdown list labels inline with their markers", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "markdown",
              text: [
                "- [ ] Pending",
                "- [x] Done",
                "- Regular bullet",
                "",
                "1. First ordered",
                "2. Second ordered",
              ].join("\n"),
            },
          ],
        }}
      />,
    );

    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(2);
    const bulletItems = [...(lists[0]?.querySelectorAll(":scope > li") ?? [])];
    const orderedItems = [...(lists[1]?.querySelectorAll(":scope > li") ?? [])];
    expect(bulletItems).toHaveLength(3);
    expect(orderedItems).toHaveLength(2);

    const pending = bulletItems[0]?.querySelector('input[type="checkbox"]');
    const done = bulletItems[1]?.querySelector('input[type="checkbox"]');
    const promoted = bulletItems[2]?.querySelector('input[type="checkbox"]');
    expect(pending).toBeInstanceOf(HTMLInputElement);
    expect(done).toBeInstanceOf(HTMLInputElement);
    expect((pending as HTMLInputElement).checked).toBe(false);
    expect((done as HTMLInputElement).checked).toBe(true);
    // Builder golden (markdown): a list with any task syntax promotes every
    // item to a task row, so the plain bullet gains an unchecked box.
    expect(promoted).toBeInstanceOf(HTMLInputElement);
    expect((promoted as HTMLInputElement).checked).toBe(false);

    // Task rows: checkbox slot + content block. Ordered lists without task
    // syntax keep the single inline label (a span, not a block div that
    // would wrap under the marker).
    expect(bulletItems[0]?.children).toHaveLength(2);
    expect(bulletItems[0]?.querySelector(":scope > span > input[type='checkbox']")).toBeTruthy();
    expect(bulletItems[2]?.children).toHaveLength(2);
    expect(orderedItems[0]?.children).toHaveLength(1);
    expect(orderedItems[0]?.firstElementChild?.tagName).toBe("SPAN");
    expect(bulletItems[0]?.textContent).toContain("Pending");
    expect(bulletItems[2]?.textContent).toContain("Regular bullet");
    expect(orderedItems[1]?.textContent).toContain("Second ordered");
  });

  it("keeps ordered, nested, and multiline task semantics", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: [
              "1. [x] Ordered done",
              "2. [ ] Ordered pending",
              "   - [x] Nested done",
              "",
              "- [ ] Multiline task",
              "  continuation",
            ].join("\n"),
          },
        ]}
      />,
    );
    const tasks = container.querySelectorAll('[data-block-type="markdown"] input[type="checkbox"]');

    expect(tasks).toHaveLength(4);
    expect((tasks[0] as HTMLInputElement).checked).toBe(true);
    expect((tasks[1] as HTMLInputElement).checked).toBe(false);
    expect((tasks[2] as HTMLInputElement).checked).toBe(true);
    expect((tasks[3] as HTMLInputElement).checked).toBe(false);
    expect(tasks[2]?.closest("ol > li ul > li")).toBeTruthy();
    expect(tasks[3]?.closest("li")?.textContent).toContain("Multiline task\ncontinuation");
    expect(
      (screen.getByRole("checkbox", { name: "Ordered done" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      (screen.getByRole("checkbox", { name: "Ordered pending" }) as HTMLInputElement).checked,
    ).toBe(false);
    expect(
      (screen.getByRole("checkbox", { name: "Nested done" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Multiline task continuation",
        }) as HTMLInputElement
      ).checked,
    ).toBe(false);
  });

  it("renders loose list paragraphs as spaced blocks", () => {
    const { container } = render(
      <BlockKit data={[{ type: "markdown", text: "- first paragraph\n\n  second paragraph" }]} />,
    );
    const item = container.querySelector('[data-block-type="markdown"] li');
    const paragraphs = item?.querySelectorAll(":scope > div");

    expect(paragraphs).toHaveLength(2);
    expect(paragraphs?.[0]?.textContent).toBe("first paragraph");
    expect(paragraphs?.[1]?.textContent).toBe("second paragraph");
  });

  it("names loose tasks from direct content without nested list text", () => {
    render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: ["- [ ] First paragraph", "", "  Second paragraph", "", "  - Nested item"].join(
              "\n",
            ),
          },
        ]}
      />,
    );
    const checkbox = screen.getByRole("checkbox", {
      name: "First paragraph Second paragraph",
    }) as HTMLInputElement;
    const item = checkbox.closest("li");

    expect(checkbox.checked).toBe(false);
    expect(checkbox.disabled).toBe(true);
    expect(item?.querySelectorAll(":scope > div > div")).toHaveLength(2);
    expect(item?.querySelector(":scope > div > ul > li")?.textContent).toBe("Nested item");
    expect(checkbox.getAttribute("aria-label")).not.toContain("Nested item");
  });

  it("spaces blockquote paragraphs without adding its nested task to the parent name", () => {
    render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: [
              "- [ ] Parent task",
              "",
              "  > **Be**fore",
              "  >",
              "  > Af*ter*",
              "  >",
              "  > - [x] Child task",
            ].join("\n"),
          },
        ]}
      />,
    );
    const parent = screen.getByRole("checkbox", {
      name: "Parent task Before After",
    }) as HTMLInputElement;
    const child = screen.getByRole("checkbox", { name: "Child task" }) as HTMLInputElement;

    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(parent.checked).toBe(false);
    expect(child.checked).toBe(true);
    expect(parent.disabled).toBe(true);
    expect(child.disabled).toBe(true);
    expect(parent.closest("li")?.contains(child)).toBe(true);
    expect(child.closest("blockquote")).toBeTruthy();
    expect(
      screen.queryByRole("checkbox", {
        name: "Parent task Before After Child task",
      }),
    ).toBeNull();
  });

  it("honors Markdown escapes without hiding real inline formatting", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: String.raw`\*literal\* **bold** \_under\_ _italic_`,
          },
        ]}
      />,
    );

    const block = container.querySelector('[data-block-type="markdown"]');
    expect(block?.textContent).toBe("*literal* bold _under_ italic");
    expect(block?.querySelectorAll("strong")).toHaveLength(1);
    expect(block?.querySelector("strong")?.textContent).toBe("bold");
    expect(block?.querySelectorAll("em")).toHaveLength(1);
    expect(block?.querySelector("em")?.textContent).toBe("italic");
    expect(block?.textContent).not.toContain("\\");
  });

  it("uses CommonMark and GFM delimiter flanking", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "**a *b* c** ***x*** foo_bar_baz *em*",
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.querySelector("strong > em")?.textContent).toBe("b");
    expect(block?.querySelector("em > strong")?.textContent).toBe("x");
    expect(block?.textContent).toContain("foo_bar_baz");
    expect(screen.getByText("em").tagName).toBe("EM");
  });

  it.each([
    ["asterisk", String.raw`*italic \* still italic*`, "em", "italic * still italic"],
    ["underscore", String.raw`_italic \_ still italic_`, "em", "italic _ still italic"],
    ["tilde", String.raw`~strike \~ still strike~`, "s", "strike ~ still strike"],
    ["double tilde", String.raw`~~strike \~~ still strike~~`, "s", "strike ~~ still strike"],
  ])("skips an odd-backslash %s closer", (_name, text, selector, expected) => {
    const { container } = render(<BlockKit data={[{ type: "markdown", text }]} />);
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe(expected);
    expect(block?.querySelector(selector)?.textContent).toBe(expected);
  });

  it.each([
    ["asterisk", String.raw`*italic \\* tail`, "em"],
    ["underscore", String.raw`_italic \\_ tail`, "em"],
    ["tilde", String.raw`~strike \\~ tail`, "s"],
  ])("accepts an even-backslash %s closer", (_name, text, selector) => {
    const { container } = render(<BlockKit data={[{ type: "markdown", text }]} />);
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toMatch(/\\ tail$/);
    expect(block?.querySelector(selector)?.textContent).toMatch(/\\$/);
  });

  it("keeps a strong span open across an escaped single asterisk", () => {
    const { container } = render(
      <BlockKit data={[{ type: "markdown", text: String.raw`**bold \* still bold**` }]} />,
    );
    const strong = container.querySelector('[data-block-type="markdown"] strong');

    expect(strong?.textContent).toBe("bold * still bold");
    expect(strong?.childNodes).toHaveLength(1);
  });

  it.each([
    ["ordinary link", "[open](https://example.com)", "open", 1],
    [
      "escaped punctuation in a label",
      String.raw`[\*literal\*](https://example.com)`,
      "*literal*",
      1,
    ],
    [
      "escaped link opener",
      String.raw`\[open](https://example.com)`,
      "[open](https://example.com)",
      0,
    ],
  ])("preserves Markdown context for an %s", (_name, text, expected, linkCount) => {
    const { container } = render(<BlockKit data={[{ type: "markdown", text }]} />);
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe(expected);
    expect(block?.querySelectorAll("a")).toHaveLength(linkCount);
  });

  it.each([
    {
      name: "closed encoded opener",
      source: "&#91;closed] separated label](https://live.example)",
      text: "[closed] separated label](https://live.example)",
      href: "https://live.example",
    },
    {
      name: "nearest repeated protected opener",
      source: "&#91;closed] &#91;literal](https://literal.example)",
      text: "[closed] [literal](https://literal.example)",
      href: undefined,
    },
  ])("recovers autolink state after a $name", ({ href, source, text }) => {
    const { container } = render(<BlockKit data={[{ type: "markdown", text: source }]} />);
    const block = container.querySelector('[data-block-type="markdown"]');
    const links = block?.querySelectorAll("a");

    expect(block?.textContent).toBe(text);
    expect(links).toHaveLength(href === undefined ? 0 : 1);
    expect(links?.[0]?.getAttribute("href")).toBe(href);
  });

  it("keeps source protection local inside a continued list item", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "- before\n  <@LIST> &#91;open](https://example.test)\n  after",
          },
        ]}
      />,
    );
    const nested = container.querySelector("li");

    expect(nested?.textContent).toContain("@LIST [open](https://example.test)");
    expect(screen.getByText("@LIST").tagName).toBe("SPAN");
    expect(nested?.querySelector('a[href="https://example.test"]')).toBeNull();
  });

  it("renders balanced link destinations, formatted labels, and unsafe fallbacks", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: [
              "[**bold**](https://example.com/a_(b))",
              String.raw`[escaped](https://example.com/a_\(b\))`,
              "[unsafe](javascript:alert(1))",
            ].join(" "),
          },
        ]}
      />,
    );
    const links = container.querySelectorAll('[data-block-type="markdown"] a');

    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute("href")).toBe("https://example.com/a_(b)");
    expect(links[0]?.querySelector("strong")?.textContent).toBe("bold");
    expect(links[1]?.getAttribute("href")).toBe("https://example.com/a_(b)");
    expect(container.textContent).toContain("unsafe");
  });

  it("flattens linked label entities without dropping readable destinations", () => {
    const imageUrl = "https://example.test/image.png";
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: `[<https://inner.example|inner> ![diagram](${imageUrl})](https://outer.example)`,
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');
    const links = block?.querySelectorAll("a");

    expect(links).toHaveLength(1);
    expect(links?.[0]?.getAttribute("href")).toBe("https://outer.example");
    expect(links?.[0]?.textContent).toContain("inner");
    expect(links?.[0]?.textContent).toContain(imageUrl);
  });

  it.each([
    ["one-backtick fence", "`code\\`", "code\\"],
    ["two-backtick fence", "``code`\\``", "code`\\"],
  ])("keeps backslashes literal in a %s", (_name, text, expected) => {
    const { container } = render(<BlockKit data={[{ type: "markdown", text }]} />);
    const code = container.querySelector('[data-block-type="markdown"] code');

    expect(code?.textContent).toBe(expected);
  });

  it("keeps character references literal inside code spans", () => {
    const { container } = render(
      <BlockKit data={[{ type: "markdown", text: "`&amp;` ``code`\\``" }]} />,
    );
    const code = container.querySelectorAll('[data-block-type="markdown"] code');

    expect(code[0]?.textContent).toBe("&amp;");
    expect(code[1]?.textContent).toBe("code`\\");
  });

  it("preserves Markdown escape context around Slack entities and emoji", () => {
    const { container } = render(
      <BlockKit
        data={[{ type: "markdown", text: String.raw`<@U123\> \<@U456> \:wave: <@U789> :wave:` }]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe("<@U123> <@U456> :wave: @U789 👋");
    expect(block?.querySelectorAll("span")).toHaveLength(2);
    expect(screen.getByRole("img", { name: ":wave:" })).toBeTruthy();
  });

  it("keeps CRLF source protection exact in nested strong and linked text", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: ["**&lt;@ENC>\r\n<@BOLD>**", "[\\<@ESC>\r\n<@LINKED>](https://example.com)"].join(
              "\n\n",
            ),
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');
    const link = block?.querySelector("a");

    expect(block?.querySelector("strong")?.textContent).toBe("<@ENC>\r\n@BOLD");
    expect(link?.textContent).toBe("<@ESC>\r\n@LINKED");
    expect(block?.querySelectorAll("span")).toHaveLength(2);
  });

  it("does not activate encoded or NUL-adjacent escaped Slack syntax", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "&lt;@U123&gt; &#58;wave&#58; <&#64;U456> \u0000\\<@U789> \\:wave: <@U000> :wave:",
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe("<@U123> :wave: <@U456> �<@U789> :wave: @U000 👋");
    expect(block?.querySelectorAll("span")).toHaveLength(2);
    expect(block?.querySelectorAll('[role="img"]')).toHaveLength(1);
  });

  it("protects normalized NUL positions across nested and transformed Markdown text", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "**<@U\u0000>** 😀 &lt;@UENC&gt; \\<@UESC> <@ULIVE>",
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe("<@U�> 😀 <@UENC> <@UESC> @ULIVE");
    expect(block?.querySelector("strong")?.textContent).toBe("<@U�>");
    expect(block?.querySelectorAll("span")).toHaveLength(1);
    expect(screen.getByText("@ULIVE")).toBeTruthy();
  });

  it("maps Unicode, NUL, numeric entities, and CR with UTF-16 source offsets", () => {
    const source = "😀\u0000&#60;@ENC>\r<@LIVE>";
    const { container } = render(<BlockKit data={[{ type: "markdown", text: source }]} />);
    const block = container.querySelector('[data-block-type="markdown"]');

    expect(block?.textContent).toBe("😀�<@ENC>\r@LIVE");
    expect(block?.querySelectorAll("span")).toHaveLength(1);
  });

  it("recognizes Slack syntax only in eligible Markdown text", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "`<@U123> :wave:` [**<@U456> :wave:**](https://example.com)",
          },
        ]}
      />,
    );
    const block = container.querySelector('[data-block-type="markdown"]');
    const code = block?.querySelector("code");
    const link = block?.querySelector("a");

    expect(code?.textContent).toBe("<@U123> :wave:");
    expect(code?.querySelector("span")).toBeNull();
    expect(link?.querySelector("strong")?.textContent).toBe("@U456 👋");
    expect(link?.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe(":wave:");
  });

  it("splits Markdown tables only on unescaped pipes", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: String.raw`| a \| b | c |
| --- | --- |
| d | e |`,
          },
        ]}
      />,
    );

    const headers = container.querySelectorAll("th");
    const cells = container.querySelectorAll("td");
    expect(headers).toHaveLength(2);
    expect(headers[0]?.textContent).toBe("a | b");
    expect(headers[1]?.textContent).toBe("c");
    expect(cells).toHaveLength(2);
  });

  it("keeps escaped pipes literal inside table code spans", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "| a | `b\\|c` |\n| --- | --- |\n| d | e |",
          },
        ]}
      />,
    );
    const headers = container.querySelectorAll("th");

    expect(headers).toHaveLength(2);
    expect(headers[1]?.querySelector("code")?.textContent).toBe("b|c");
  });

  it("treats a pipe after an even backslash run as a table delimiter", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: String.raw`| a \\| b | c |
| --- | --- | --- |
| d | e | f |`,
          },
        ]}
      />,
    );

    const headers = container.querySelectorAll("th");
    expect(headers).toHaveLength(3);
    expect(headers[0]?.textContent).toBe("a \\");
    expect(headers[1]?.textContent).toBe("b");
    expect(headers[2]?.textContent).toBe("c");
  });

  it("normalizes ragged GFM rows and applies every alignment", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "markdown",
            text: [
              "| none | left | center | right |",
              "| --- | :--- | :---: | ---: |",
              "| short |",
              "| one | two | three | four | discarded |",
            ].join("\n"),
          },
        ]}
      />,
    );
    const headers = [...container.querySelectorAll("th")];
    const rows = [...container.querySelectorAll("tbody tr")];

    expect(headers.map((cell) => cell.style.textAlign)).toEqual(["", "left", "center", "right"]);
    expect(rows).toHaveLength(2);
    expect([...rows[0]!.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual([
      "short",
      "",
      "",
      "",
    ]);
    expect([...rows[1]!.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual([
      "one",
      "two",
      "three",
      "four",
    ]);
    expect([...rows[1]!.querySelectorAll("td")].map((cell) => cell.style.textAlign)).toEqual([
      "",
      "left",
      "center",
      "right",
    ]);
  });

  it("does not apply Markdown escape rules to other text surfaces", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "section",
            text: { type: "plain_text", text: String.raw`\*plain\*` },
          },
          {
            type: "section",
            text: { type: "mrkdwn", text: String.raw`\*mrkdwn\*` },
          },
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: String.raw`\*rich\*` }],
              },
            ],
          },
        ]}
      />,
    );

    const blocks = container.querySelectorAll("[data-block-type]");
    expect(blocks[0]?.textContent).toBe(String.raw`\*plain\*`);
    expect(blocks[1]?.textContent).toBe("\\mrkdwn\\");
    expect(blocks[1]?.querySelector("strong")?.textContent).toBe("mrkdwn\\");
    expect(blocks[2]?.textContent).toBe(String.raw`\*rich\*`);
    expect(blocks[2]?.querySelector("strong")).toBeNull();
  });

  it("renders JSON strings with mrkdwn, links, and mentions", () => {
    const data = JSON.stringify({
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "Hello *team* — <https://example.com|open> for <@U123>",
          },
        },
      ],
    });

    render(<BlockKit data={data} resolvers={{ user: (id) => (id === "U123" ? "Ada" : id) }} />);

    expect(screen.getByText("team").tagName).toBe("STRONG");
    expect(screen.getByRole("link", { name: "open" }).getAttribute("href")).toBe(
      "https://example.com",
    );
    expect(screen.getByText("@Ada")).toBeTruthy();
  });

  it("renders entity inlines inside rich_text_preformatted as plain code text", () => {
    const data: BlockKitData = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_preformatted",
              elements: [
                { type: "text", text: "deployed by " },
                { type: "user", user_id: "U123" },
                { type: "text", text: " in " },
                { type: "channel", channel_id: "C042" },
                { type: "text", text: " " },
                { type: "emoji", name: "rocket" },
                { type: "text", text: " " },
                { type: "broadcast", range: "here" },
                { type: "text", text: " at " },
                { type: "date", timestamp: 1392734382, format: "{date_short}" },
              ],
            },
          ],
        },
      ],
    };

    const { container } = render(
      <BlockKit
        data={data}
        resolvers={{
          user: (id) => (id === "U123" ? "Ada" : id),
          channel: (id) => (id === "C042" ? "releases" : id),
        }}
      />,
    );

    const pre = container.querySelector("pre");
    expect(pre?.textContent).toBe("deployed by @Ada in #releases :rocket: @here at Feb 18, 2014");
    // Slack shows these as plain code text — no mention chips, links, or fallbacks.
    expect(pre?.querySelector("[data-unhandled-rich-text-element]")).toBeNull();
    expect(pre?.querySelector("a")).toBeNull();
  });

  it("emits typed actions from interactive elements", () => {
    const actions: BlockKitAction[] = [];
    const data: BlockKitData = {
      blocks: [
        {
          type: "actions",
          block_id: "approval",
          elements: [
            {
              type: "button",
              action_id: "approve",
              value: "request-42",
              text: { type: "plain_text", text: "Approve" },
            },
          ],
        },
      ],
    };

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(actions).toEqual([
      {
        actionId: "approve",
        blockId: "approval",
        type: "button",
        value: "request-42",
      },
    ]);
  });

  it("renders initial selections and emits every multi-select value", () => {
    const actions: BlockKitAction[] = [];
    const alpha = {
      text: { type: "plain_text" as const, text: "Alpha" },
      value: "alpha",
    };
    const beta = {
      text: { type: "plain_text" as const, text: "Beta" },
      value: "beta",
    };
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [
          {
            type: "static_select",
            action_id: "single",
            placeholder: { type: "plain_text", text: "Pick one" },
            initial_option: beta,
            options: [alpha, beta],
          },
          {
            type: "multi_static_select",
            action_id: "multi",
            placeholder: { type: "plain_text", text: "Pick many" },
            initial_options: [beta],
            options: [alpha, beta],
          },
        ],
      },
    ];

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const single = screen.getByRole("combobox", { name: "Pick one" });
    const multi = screen.getByRole("button", { name: "Pick many" });

    expect(single.parentElement?.querySelector("[data-select-value]")?.textContent).toBe("Beta");
    expect(single.getAttribute("aria-expanded")).toBe("false");
    expect(multi.textContent).toBe("1 selected");
    expect(multi.getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(multi);
    const dialog = screen.getByRole("dialog", { name: "Pick many" });
    fireEvent.mouseDown(dialog.querySelector("[data-select-face]") as HTMLElement);
    const list = screen.getByRole("listbox", { name: "Pick many" });
    expect(list.getAttribute("aria-multiselectable")).toBe("true");
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.getAttribute("aria-selected"))).toEqual([
      "false",
      "true",
    ]);

    fireEvent.click(options[0] as HTMLElement);
    expect(actions).toEqual([]);
    expect(
      screen.getAllByRole("option").map((option) => option.getAttribute("aria-selected")),
    ).toEqual(["true", "true"]);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(actions.at(-1)).toEqual({
      actionId: "multi",
      type: "multi_static_select",
      values: ["beta", "alpha"],
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(multi.textContent).toBe("2 selected");
  });

  it("emits the complete checked option set", () => {
    const actions: BlockKitAction[] = [];
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [
          {
            type: "checkboxes",
            action_id: "choices",
            options: [
              {
                text: { type: "plain_text", text: "Alpha" },
                value: "alpha",
              },
              {
                text: { type: "plain_text", text: "Beta" },
                value: "beta",
              },
            ],
            initial_options: [
              {
                text: { type: "plain_text", text: "Beta" },
                value: "beta",
              },
            ],
          },
        ],
      },
    ];

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Alpha" }));

    expect(actions.at(-1)).toEqual({
      actionId: "choices",
      type: "checkboxes",
      values: ["alpha", "beta"],
    });
  });

  it("uses local datetime values and emits rich-text edits", () => {
    const actions: BlockKitAction[] = [];
    const timestamp = 1_720_000_000;
    const date = new Date(timestamp * 1000);
    // The datetimepicker time pill shows LOCAL wall time for the absolute
    // instant.
    const expectedTime = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: true,
      minute: "2-digit",
    }).format(date);
    const data: BlockKitData = [
      {
        type: "input",
        label: { type: "plain_text", text: "When" },
        element: {
          type: "datetimepicker",
          action_id: "when",
          initial_date_time: timestamp,
        },
      },
      {
        type: "input",
        label: { type: "plain_text", text: "Notes" },
        element: {
          type: "rich_text_input",
          action_id: "notes",
          initial_value: {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "Initial" }],
              },
            ],
          },
        },
      },
    ];

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );

    expect(document.querySelector('[data-picker="time"] [data-picker-value]')?.textContent).toBe(
      expectedTime,
    );
    const editor = screen.getByRole("textbox");
    editor.textContent = "Edited";
    fireEvent.input(editor);

    expect(actions.at(-1)).toEqual({
      actionId: "notes",
      type: "rich_text_input",
      value: "Edited",
    });
  });

  it("keeps composer chrome display-only and file-input hints flush with the button", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Files" },
              hint: { type: "plain_text", text: "PNG or JPG" },
              element: { type: "file_input", action_id: "files" },
            },
            {
              type: "input",
              label: { type: "plain_text", text: "Notes" },
              element: { type: "rich_text_input", action_id: "notes" },
            },
          ],
        }}
      />,
    );

    const chrome = [
      screen.getByRole("button", { name: "Bold" }),
      screen.getByRole("button", { name: "Hide formatting" }),
      screen.getByRole("button", { name: "Emoji" }),
    ];
    for (const button of chrome) {
      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(button.tabIndex).toBe(-1);
    }

    const block = screen.getByText("Files").closest("[data-block-type='input']");
    const hint = screen.getByText("PNG or JPG");
    const upload = screen.getByText("Upload File");
    const fieldset = upload.parentElement?.parentElement;
    expect(fieldset).not.toBe(block);
    expect(fieldset?.contains(screen.getByText("Files"))).toBe(true);
    expect(fieldset?.contains(hint)).toBe(true);
    expect(upload.closest("span")?.nextElementSibling?.textContent).toContain("PNG or JPG");
  });

  it("renders rich text styles and resolved references", () => {
    const data: BlockKitData = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Bold", style: { bold: true } },
                { type: "text", text: " and " },
                { type: "channel", channel_id: "C123" },
              ],
            },
            {
              type: "rich_text_list",
              style: "ordered",
              offset: 2,
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "Third" }],
                },
              ],
            },
          ],
        },
      ],
    };

    render(
      <BlockKit data={data} resolvers={{ channel: (id) => (id === "C123" ? "general" : id) }} />,
    );

    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getByText("#general")).toBeTruthy();
    expect(screen.getByRole("list").getAttribute("start")).toBe("3");
  });

  it("renders labeled user mentions and broadcasts as mentions, not raw ids or links", () => {
    const data = JSON.stringify({
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "<@U024BE7LH|bob> ping <!here|here>",
          },
        },
      ],
    });

    const { container } = render(<BlockKit data={data} />);

    // Without a resolver the legacy label is the best display name.
    expect(screen.getByText("@bob")).toBeTruthy();
    expect(screen.getByText("@here")).toBeTruthy();
    expect(screen.queryByText(/U024BE7LH/)).toBeNull();
    expect(container.querySelector("a")).toBeNull();

    const resolved = render(
      <BlockKit data={data} resolvers={{ user: (id) => (id === "U024BE7LH" ? "Bob Real" : id) }} />,
    );
    expect(resolved.getByText("@Bob Real")).toBeTruthy();
  });

  it("renders citations, tags and entity slugs as Slack's inline chips", () => {
    const data: BlockKitData = {
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "citation",
                  index: 1,
                  text: "Source title",
                  url: "https://example.com/source",
                  details: { citation_type: "web", display_name: "example.com" },
                },
                {
                  type: "citation",
                  index: 2,
                  text: "Memory",
                  from_llm: true,
                  details: { citation_type: "memory", memory_id: "M1" },
                },
                { type: "tag", text: "urgent" },
                { type: "canvas", file_id: "F1", text: "Roadmap" },
                {
                  type: "work_object_mention",
                  url: "https://example.com/issue/1",
                  text: "PROJ-1",
                },
                { type: "work_object_mention", url: "javascript:alert(1)", text: "Unsafe" },
                { type: "canvas_user_mention", user_id: "U1" },
                {
                  type: "attachment_mention",
                  url: "https://example.com/file.pdf",
                  text: "file.pdf",
                },
                {
                  type: "canvas_message_unfurl",
                  root_message_channel: "C1",
                  root_message_ts: "1700000000.000100",
                },
                { type: "salesforce_data_field", salesforce_record_id: "001xx000003DGbYAAW" },
                { type: "team", team_id: "T1" },
              ],
            },
          ],
        },
      ],
    };

    const { container } = render(
      <BlockKit data={data} resolvers={{ user: (id) => (id === "U1" ? "Ada" : id) }} />,
    );
    expect(container.querySelector('[data-reference="canvas_message_unfurl"]')).toBeNull();
    expect(container.querySelector('[data-reference="salesforce_data_field"]')).toBeNull();
    expect(container.querySelector('[data-mention="team"]')).toBeNull();
    expect(container.textContent).not.toContain("1700000000");
    expect(container.textContent).not.toContain("001xx");
    expect(container.textContent).not.toContain("T1");

    const web = container.querySelector('a[data-citation="web"]');
    expect(web?.getAttribute("href")).toBe("https://example.com/source");
    expect(web?.querySelector("b")?.textContent).toBe("1");
    expect(web?.textContent).toContain("example.com");
    expect(web?.querySelector("svg[data-icon='link']")).toBeTruthy();
    const memory = container.querySelector('[data-citation="memory"]');
    expect(memory?.tagName).toBe("SPAN");
    expect(memory?.textContent).toBe("2· Memory");
    expect(screen.getByText("urgent").getAttribute("data-reference")).toBe("tag");
    const canvas = container.querySelector('[data-reference="canvas"]');
    expect(canvas?.tagName).toBe("SPAN");
    expect(canvas?.textContent).toBe("Roadmap");
    expect(canvas?.querySelector("svg[data-icon='notebook-text']")).toBeTruthy();
    const links = container.querySelectorAll('a[data-reference="work_object_mention"]');
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("https://example.com/issue/1");
    expect(screen.getByText("Unsafe").closest("a")).toBeNull();
    expect(screen.getByText("@Ada").getAttribute("data-mention")).toBe("canvas_user");
    expect(screen.getByText("file.pdf").getAttribute("href")).toBe("https://example.com/file.pdf");
  });

  it("degrades malformed citations and references without throwing", () => {
    const malformed = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "citation", index: 4 } as unknown as { type: "citation" },
                    { type: "citation", index: 5, details: null } as unknown as {
                      type: "citation";
                    },
                    { type: "attachment_mention", url: { nested: true } } as unknown as {
                      type: "attachment_mention";
                    },
                  ],
                },
              ],
            },
          ],
        }}
      />,
    );

    expect(malformed.container.querySelectorAll("[data-citation]")).toHaveLength(2);
    expect(malformed.getByText("4")).toBeTruthy();
    expect(malformed.getByText("5")).toBeTruthy();
    expect(
      malformed.container.querySelector('[data-unhandled-rich-text-element="attachment_mention"]'),
    ).toBeTruthy();
  });

  it("renders and paginates data tables", () => {
    const data: BlockKitData = {
      blocks: [
        {
          type: "data_table",
          caption: "People",
          page_size: 2,
          rows: [
            [{ type: "raw_text", text: "Name" }],
            [{ type: "raw_text", text: "Ada" }],
            [{ type: "raw_text", text: "Grace" }],
            [{ type: "raw_text", text: "Linus" }],
          ],
        },
      ],
    };

    render(<BlockKit data={data} />);
    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.queryByText("Linus")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Linus")).toBeTruthy();
    expect(screen.queryByText("Ada")).toBeNull();
  });

  it("renders data-table row headers with table semantics", () => {
    const data: BlockKitData = [
      {
        type: "data_table",
        caption: "People",
        row_header_column_index: 0,
        rows: [
          [
            { type: "raw_text", text: "Name" },
            { type: "raw_text", text: "Score" },
          ],
          [
            { type: "raw_text", text: "Ada" },
            { type: "raw_number", value: 10, text: "10" },
          ],
        ],
      },
    ];

    render(<BlockKit data={data} />);

    expect(screen.getByRole("columnheader", { name: "Name" })).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Ada" })).toBeTruthy();
  });

  it("marks light and dark themes without global state", () => {
    const { rerender } = render(<BlockKit data={[{ type: "divider" }]} />);
    const defaultRoot = screen.getByRole("article");
    expect(defaultRoot.getAttribute("data-theme")).toBe("light");
    const lightClass = defaultRoot.className;

    rerender(<BlockKit data={[{ type: "divider" }]} theme="light" />);
    expect(screen.getByRole("article").getAttribute("data-theme")).toBe("light");
    expect(screen.getByRole("article").className).toBe(lightClass);

    rerender(<BlockKit data={[{ type: "divider" }]} theme="dark" />);
    expect(screen.getByRole("article").getAttribute("data-theme")).toBe("dark");
    expect(screen.getByRole("article").className).not.toBe(lightClass);
  });

  it("throws when theme is not light or dark", () => {
    const invalidTheme = "system" as BlockKitTheme;
    expect(() => {
      render(<BlockKit data={[{ type: "divider" }]} theme={invalidTheme} />);
    }).toThrow(/Unreachable value: "system"/);
  });

  it("keeps Block and standalone blocks independently composable", () => {
    render(
      <BlockKitProvider surface="message">
        <Block
          block={{
            type: "section",
            text: { type: "plain_text", text: "Dispatched section" },
          }}
        />
        <SectionBlock
          block={{
            type: "section",
            text: { type: "plain_text", text: "Standalone section" },
          }}
        />
        <Block block={{ type: "future_block", text: "Future" }} />
      </BlockKitProvider>,
    );

    expect(screen.getByText("Dispatched section")).toBeTruthy();
    expect(screen.getByText("Standalone section")).toBeTruthy();
    expect(screen.getByText("Future").closest("[data-unhandled-block]")).toBeTruthy();
  });

  it("falls back for unknown blocks inside BlockKit data", () => {
    render(
      <BlockKit
        data={[{ type: "future_block", text: "Future payload" }, { type: "divider" }, null]}
      />,
    );

    expect(screen.getByText("Future payload").closest("[data-unhandled-block]")).toBeTruthy();
    expect(screen.getByRole("article").querySelector('[data-block-type="divider"]')).toBeTruthy();
    expect(
      screen
        .getByRole("article")
        .querySelector('[data-unhandled-block][data-block-type="unknown"]'),
    ).toBeTruthy();
  });

  it("dispatches legal container children and falls back for unknown or illegal ones", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "container",
            title: { type: "plain_text", text: "Box" },
            child_blocks: [
              {
                type: "section",
                text: { type: "plain_text", text: "Legal child" },
              },
              { type: "divider" },
              { type: "future_child", text: "Unknown child" },
              { type: "markdown", text: "Illegal markdown" },
              { type: "alert", text: { type: "plain_text", text: "Illegal alert" } },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText("Legal child")).toBeTruthy();
    expect(container.querySelector('[data-block-type="divider"]')).toBeTruthy();
    expect(screen.getByText("Unknown child").closest("[data-unhandled-block]")).toBeTruthy();
    expect(
      container.querySelector('[data-unhandled-block][data-block-type="markdown"]')?.textContent,
    ).toBe("Illegal markdown");
    expect(container.querySelector('[data-unhandled-block][data-block-type="alert"]')).toBeTruthy();
  });

  it("keeps shared provider resolver defaults frozen", () => {
    let resolvers: BlockKitResolvers | undefined;
    function Probe() {
      resolvers = useBlockKitContext().resolvers;
      return null;
    }

    render(
      <BlockKitProvider>
        <Probe />
      </BlockKitProvider>,
    );

    expect(resolvers).toBeDefined();
    expect(Object.isFrozen(resolvers)).toBe(true);
    expect(() => {
      (resolvers as { user?: (id: string) => string }).user = () => "polluted";
    }).toThrow(/Cannot add property user/);

    render(
      <BlockKit
        data={[
          {
            type: "section",
            text: { type: "mrkdwn", text: "<@U123>" },
          },
        ]}
      />,
    );
    expect(screen.getByText("@U123")).toBeTruthy();
    expect(screen.queryByText("@polluted")).toBeNull();
  });

  it("plots Cartesian chart points in axis category order", () => {
    const data: BlockKitData = [
      {
        type: "data_visualization",
        title: "Revenue",
        chart: {
          type: "bar",
          axis_config: { categories: ["Jan", "Feb"] },
          series: [
            {
              name: "Revenue",
              data: [
                { label: "Feb", value: 20 },
                { label: "Jan", value: 10 },
              ],
            },
          ],
        },
      },
    ];

    const { container } = render(<BlockKit data={data} />);
    const january = container.querySelector('path[data-category="Jan"]');
    const february = container.querySelector('path[data-category="Feb"]');

    const pathStartX = (element: Element | null): number => {
      const match = /^M([\d.]+)/.exec(element?.getAttribute("d") ?? "");
      return match?.[1] === undefined ? Number.NaN : Number(match[1]);
    };
    const januaryX = pathStartX(january);
    const februaryX = pathStartX(february);
    expect(Number.isFinite(januaryX)).toBe(true);
    expect(Number.isFinite(februaryX)).toBe(true);
    // Feb was listed before Jan in the series; axis category order must win.
    expect(januaryX).toBeLessThan(februaryX);
  });

  it("renders JSON strings as a single block, a block array, or a payload", () => {
    const { rerender } = render(<BlockKit data='{"type":"divider"}' />);
    expect(
      screen.getByRole("article").querySelectorAll('[data-block-type="divider"]'),
    ).toHaveLength(1);

    rerender(
      <BlockKit data='[{"type":"divider"},{"type":"section","text":{"type":"plain_text","text":"Array JSON"}}]' />,
    );
    expect(screen.getByText("Array JSON")).toBeTruthy();
    expect(screen.getByRole("article").querySelectorAll("[data-block-type]")).toHaveLength(2);

    rerender(
      <BlockKit data='{"blocks":[{"type":"section","text":{"type":"plain_text","text":"Payload JSON"}}]}' />,
    );
    expect(screen.getByText("Payload JSON")).toBeTruthy();
    expect(screen.getByRole("article").querySelector('[data-block-type="divider"]')).toBeNull();
  });
});
