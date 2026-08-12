import { describe, expect, it } from "vitest";

import type { Block, RichTextList } from "../../src/blocks/types.js";
import { HEADER_TEXT_MAX_CHARS } from "../../src/constants.js";
import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

function richTextLists(blocks: ReadonlyArray<Block>): RichTextList[] {
  const rich = blocks.find((b) => b.type === "rich_text");
  if (rich?.type !== "rich_text") {
    throw new Error("expected rich_text");
  }
  return rich.elements.filter((e) => e.type === "rich_text_list");
}

function listItemTexts(list: RichTextList): string[] {
  return list.elements.map((s) =>
    s.elements.map((e) => (e.type === "text" ? e.text : "")).join(""),
  );
}

function firstRichTextSectionElements(blocks: ReadonlyArray<Block>) {
  const rich = blocks.find((b) => b.type === "rich_text");
  if (rich?.type !== "rich_text") {
    throw new Error("expected rich_text");
  }
  const section = rich.elements[0];
  if (section?.type !== "rich_text_section") {
    throw new Error("expected section");
  }
  return section.elements;
}

describe("core adapters", () => {
  it("maps headings, paragraphs, lists, divider, quote", async () => {
    const md = `# H1

Hello **world** and *italic* and ~~strike~~ and \`code\`.

## H2

- one
- two

1. a
2. b

---

> quote line
`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "header")).toBe(true);
    expect(result.blocks.some((b) => b.type === "divider")).toBe(true);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(result.text.trim().length).toBeGreaterThan(0);
  });

  it("emits emoji elements for known shortcodes", async () => {
    const result = await convert("Hi :wave: there");
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") return;
    const section = rich.elements[0];
    expect(section?.type).toBe("rich_text_section");
    if (section?.type !== "rich_text_section") return;
    expect(section.elements.some((e) => e.type === "emoji" && e.name === "wave")).toBe(true);
  });

  it("task lists prefer markdown block", async () => {
    const result = await convert(`- [ ] todo
- [x] done`);
    validateBlocks(result.blocks);
    expect(result.blocks[0]?.type).toBe("markdown");
    if (result.blocks[0]?.type === "markdown") {
      expect(result.blocks[0].text).toContain("- [ ]");
      expect(result.blocks[0].text).toContain("- [x]");
    }
  });

  it("task lists fall back to unicode when markdownBlock off", async () => {
    const result = await convert(`- [ ] todo`, {
      capabilities: "conservative",
    });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(result.degradations.some((d) => d.to.includes("unicode"))).toBe(true);
  });

  it("interleaves nested bullet lists at their parent item position", async () => {
    const result = await convert(`- a
  - a1
- b`);
    validateBlocks(result.blocks);
    const lists = richTextLists(result.blocks);
    expect(
      lists.map((l) => ({
        indent: l.indent,
        items: listItemTexts(l),
      })),
    ).toEqual([
      { indent: 0, items: ["a"] },
      { indent: 1, items: ["a1"] },
      { indent: 0, items: ["b"] },
    ]);
  });

  it("batches nest-free prior siblings with the nested parent item", async () => {
    // Slack's own rich_text examples put nest-free siblings in the same chunk as
    // the parent (nest attaches to the last item of the preceding same-indent list).
    const result = await convert(`1. a
2. b
   1. b1
3. c`);
    validateBlocks(result.blocks);
    const lists = richTextLists(result.blocks);
    expect(
      lists.map((l) => ({
        indent: l.indent,
        offset: l.offset,
        items: listItemTexts(l),
      })),
    ).toEqual([
      { indent: 0, offset: undefined, items: ["a", "b"] },
      { indent: 1, offset: undefined, items: ["b1"] },
      { indent: 0, offset: 2, items: ["c"] },
    ]);
  });

  it("continues ordered numbering after a nested list via offset", async () => {
    const result = await convert(`1. a
   1. a1
2. b
3. c`);
    validateBlocks(result.blocks);
    const lists = richTextLists(result.blocks);
    expect(
      lists.map((l) => ({
        indent: l.indent,
        offset: l.offset,
        items: listItemTexts(l),
      })),
    ).toEqual([
      { indent: 0, offset: undefined, items: ["a"] },
      { indent: 1, offset: undefined, items: ["a1"] },
      { indent: 0, offset: 1, items: ["b", "c"] },
    ]);
  });

  it("keeps explicit ordered start when continuing after a nested list", async () => {
    const result = await convert(`3. a
   - x
4. b`);
    validateBlocks(result.blocks);
    expect(richTextLists(result.blocks).map((l) => l.offset)).toEqual([2, undefined, 3]);
  });

  it("interleaves nested unicode task lists at their parent item position", async () => {
    const result = await convert(
      `- [ ] parent
  - [x] child
- [ ] tail`,
      { capabilities: "conservative" },
    );
    validateBlocks(result.blocks);
    const lists = richTextLists(result.blocks);
    expect(
      lists.map((l) => ({
        indent: l.indent,
        items: listItemTexts(l),
      })),
    ).toEqual([
      { indent: 0, items: ["☐ parent"] },
      { indent: 1, items: ["☑ child"] },
      { indent: 0, items: ["☐ tail"] },
    ]);
  });

  it("admonitions get styled first line", async () => {
    const result = await convert(`> [!NOTE]
> Be careful`);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const quote = rich.elements.find((e) => e.type === "rich_text_quote");
    if (quote?.type !== "rich_text_quote") throw new Error("expected quote");
    const first = quote.elements[0];
    expect(first?.type).toBe("text");
    if (first?.type === "text") {
      expect(first.text).toContain("Note");
      expect(first.style?.bold).toBe(true);
    }
  });

  it("code fence preserves language when flagged", async () => {
    const result = await convert("```ts\nconst x = 1;\n```");
    validateBlocks(result.blocks);
    const rich = result.blocks[0];
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const pre = rich.elements[0];
    if (pre?.type !== "rich_text_preformatted") throw new Error("expected pre");
    expect(pre.language).toBe("ts");
  });

  it("images validate public urls", async () => {
    const ok = await convert("![cat](https://example.com/cat.png)");
    validateBlocks(ok.blocks);
    expect(ok.blocks.some((b) => b.type === "image")).toBe(true);

    const bad = await convert("![x](http://localhost/a.png)");
    validateBlocks(bad.blocks);
    expect(bad.degradations.some((d) => d.nodeType === "image")).toBe(true);
  });

  it("degrades relative link URLs to text with suffix (Slack requires absolute URLs)", async () => {
    const result = await convert(
      "[frag](#section) and [rel](/path/page) and [ok](https://example.com)",
    );
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const links = section.elements.filter((e) => e.type === "link");
    expect(links).toEqual([
      { type: "link", url: "https://example.com", text: "ok", style: undefined },
    ]);
    const text = section.elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(text).toContain("frag (#section)");
    expect(text).toContain("rel (/path/page)");
    expect(
      result.degradations.filter((d) => d.nodeType === "link" && d.to === "text"),
    ).toHaveLength(2);
  });

  it("keeps mailto links as links", async () => {
    const result = await convert("[mail](mailto:a@example.com)");
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toContainEqual({
      type: "link",
      url: "mailto:a@example.com",
      text: "mail",
      style: undefined,
    });
  });

  it("degrades inline anchors with relative hrefs to text with suffix", async () => {
    const result = await convert(`see <a href="/rel">label</a> end`);
    validateBlocks(result.blocks);
    const json = JSON.stringify(result.blocks);
    expect(json).not.toContain('"type":"link"');
    expect(json).toContain("label (/rel)");
    expect(result.degradations.some((d) => d.nodeType === "link" && d.to === "text")).toBe(true);
  });

  it("degrades empty-label invalid markdown links the same way as empty HTML anchors", async () => {
    const markdown = await convert("[](/rel)");
    const html = await convert(`<a href="/rel"></a>`);
    validateBlocks(markdown.blocks);
    validateBlocks(html.blocks);
    expect(firstRichTextSectionElements(markdown.blocks)).toEqual([
      { type: "text", text: "/rel", style: undefined },
    ]);
    expect(firstRichTextSectionElements(html.blocks)).toEqual([
      { type: "text", text: "/rel", style: undefined },
    ]);
    expect(markdown.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "link", from: "link", to: "text" }),
    );
    expect(html.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "link", from: "link", to: "text" }),
    );
  });

  it("uses the URL as link text when a valid link has an empty label", async () => {
    const markdown = await convert("[](https://example.com)");
    const html = await convert(`<a href="https://example.com"></a>`);
    validateBlocks(markdown.blocks);
    validateBlocks(html.blocks);
    const link = {
      type: "link",
      url: "https://example.com",
      text: "https://example.com",
      style: undefined,
    };
    expect(firstRichTextSectionElements(markdown.blocks)).toEqual([link]);
    expect(firstRichTextSectionElements(html.blocks)).toEqual([link]);
    expect(markdown.degradations).toEqual([]);
    expect(html.degradations).toEqual([]);
  });

  it("skips the URL suffix when the degraded label equals the URL", async () => {
    const result = await convert(`[/path](/path) and <a href="/path">/path</a>`);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const text = section.elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(text).not.toContain("/path (/path)");
    expect(text).toContain("/path and /path");
    // Same rule the image degradation path already applies (url !== label).
    expect(result.degradations.filter((d) => d.nodeType === "link")).toHaveLength(2);
  });

  it("degrades inline images with non-link-safe URLs to text, not links", async () => {
    const result = await convert("see ![alt](ftp://host/i.png) mid ![noalt]() end");
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements.some((e) => e.type === "link")).toBe(false);
    const text = section.elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(text).toContain("alt (ftp://host/i.png)");
    expect(text).toContain("noalt");
    expect(text).not.toContain("#");
    expect(result.degradations.filter((d) => d.nodeType === "image")).toHaveLength(2);
  });

  it("keeps inline links for https images that just are not embeddable", async () => {
    const result = await convert("see ![doc](https://example.com/file.pdf) end");
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toContainEqual({
      type: "link",
      url: "https://example.com/file.pdf",
      text: "doc",
      style: undefined,
    });
  });

  it("lone-image fallback section never emits mrkdwn links for invalid URLs", async () => {
    const result = await convert("![alt](ftp://host/i.png)");
    validateBlocks(result.blocks);
    const section = result.blocks[0];
    if (section?.type !== "section" || section.text === undefined) {
      throw new Error("expected section");
    }
    expect(section.text.text).toBe("alt (ftp://host/i.png)");

    const empty = await convert("![]()");
    validateBlocks(empty.blocks);
    const emptySection = empty.blocks[0];
    if (emptySection?.type !== "section" || emptySection.text === undefined) {
      throw new Error("expected section");
    }
    expect(emptySection.text.text).toBe("image");
  });

  it("numbers footnotes by first reference order", async () => {
    const md = `See[^second] then[^first].

[^first]: First definition
[^second]: Second definition
`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    const text = JSON.stringify(result.blocks);
    // First reference in body is [^second] → [1]; [^first] → [2]
    expect(text).toContain("[1]");
    expect(text).toContain("[2]");
    expect(text.indexOf("[1]")).toBeLessThan(text.indexOf("[2]"));
    const context = result.blocks.find((b) => b.type === "context");
    expect(context?.type).toBe("context");
    if (context?.type === "context") {
      const notes = context.elements.map((e) => (e.type === "mrkdwn" ? e.text : "")).join("\n");
      expect(notes).toMatch(/\[1\].*Second definition/);
      expect(notes).toMatch(/\[2\].*First definition/);
    }
  });

  it("hoists public images from list items", async () => {
    const result = await convert(`- before ![dog](https://example.com/dog.png) after`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(result.blocks.some((b) => b.type === "image")).toBe(true);
  });

  it("flags images dropped from inside a link", async () => {
    // The README badge idiom. Slack's rich_text link element carries plain text, so a
    // nested image cannot survive — but losing it unrecorded is the bug.
    const result = await convert(
      "[![Build](https://img.shields.io/badge/build-passing.png)](https://ci.example.com)",
    );
    validateBlocks(result.blocks);
    const dropped = result.degradations.find((d) => d.nodeType === "image" && d.to === "text");
    expect(dropped).toBeDefined();
    expect(JSON.stringify(result.blocks)).toContain("https://ci.example.com");
  });

  it("flags images dropped from inside a reference link", async () => {
    const result = await convert(
      "[![Logo](https://example.com/logo.png)][home]\n\n[home]: https://example.com",
    );
    validateBlocks(result.blocks);
    expect(result.degradations.some((d) => d.nodeType === "image" && d.to === "text")).toBe(true);
  });

  it("applies mentionResolvers for @user and #channel", async () => {
    const result = await convert("Hi @alice and #general", {
      mentionResolvers: {
        resolveUser: (handle) => (handle === "alice" ? "U123" : undefined),
        resolveChannel: (name) => (name === "general" ? "C456" : undefined),
      },
    });
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements.some((e) => e.type === "user" && e.user_id === "U123")).toBe(true);
    expect(section.elements.some((e) => e.type === "channel" && e.channel_id === "C456")).toBe(
      true,
    );
  });

  it("resolves mentions in headings via rich_text (header is plain_text only)", async () => {
    const result = await convert("# Hello @alice", {
      mentionResolvers: {
        resolveUser: (handle) => (handle === "alice" ? "U123" : undefined),
      },
    });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "header")).toBe(false);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements.some((e) => e.type === "user" && e.user_id === "U123")).toBe(true);
    expect(result.degradations.some((d) => d.nodeType === "heading")).toBe(true);
  });

  it("does not swallow sentence punctuation into @handles", async () => {
    const result = await convert("ping @sarah. then @sarah... and @sarah.doe wins", {
      mentionResolvers: {
        resolveUser: (handle) =>
          handle === "sarah" ? "U777" : handle === "sarah.doe" ? "U888" : undefined,
      },
    });
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const users = section.elements.filter((e) => e.type === "user");
    expect(users).toEqual([
      { type: "user", user_id: "U777", style: undefined },
      { type: "user", user_id: "U777", style: undefined },
      { type: "user", user_id: "U888", style: undefined },
    ]);
    const text = section.elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(text).toBe("ping . then ... and  wins");
  });

  it("leaves dot-led handles as literal text", async () => {
    const result = await convert("see @.hidden now", {
      mentionResolvers: { resolveUser: () => "U999" },
    });
    validateBlocks(result.blocks);
    expect(JSON.stringify(result.blocks)).not.toContain('"type":"user"');
    expect(JSON.stringify(result.blocks)).toContain("@.hidden");
  });

  it("does not treat email local-parts as @mentions", async () => {
    const result = await convert("Email user@example.com please", {
      mentionResolvers: {
        resolveUser: () => "U999",
      },
    });
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements.some((e) => e.type === "user")).toBe(false);
  });

  it("records degradations when headerLevel / preformattedLanguage are off", async () => {
    const result = await convert("# Title\n\n```js\nconst x = 1;\n```", {
      capabilityOverrides: { headerLevel: false, preformattedLanguage: false },
    });
    validateBlocks(result.blocks);
    expect(
      result.degradations.some((d) => d.nodeType === "heading" && d.reason.includes("headerLevel")),
    ).toBe(true);
    expect(
      result.degradations.some(
        (d) => d.nodeType === "code" && d.reason.includes("preformattedLanguage"),
      ),
    ).toBe(true);
  });

  it("clamps lone-image section fallback text to 3000 chars", async () => {
    const url = `http://localhost/${"a".repeat(3200)}`;
    const result = await convert(`![x](${url})`);
    validateBlocks(result.blocks);
    const section = result.blocks.find((b) => b.type === "section");
    expect(section?.type).toBe("section");
    if (section?.type !== "section" || section.text === undefined) return;
    expect(section.text.text.length).toBeLessThanOrEqual(3000);
    expect(result.degradations.some((d) => d.reason.includes("3000"))).toBe(true);
  });

  it("omits math preformatted language when capability is off", async () => {
    const result = await convert("$$\nx^2\n$$", {
      enableMath: true,
      capabilityOverrides: { preformattedLanguage: false },
    });
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") return;
    const pre = rich.elements[0];
    expect(pre?.type).toBe("rich_text_preformatted");
    if (pre?.type !== "rich_text_preformatted") return;
    expect(pre.language).toBeUndefined();
    expect(
      result.degradations
        .filter((degradation) => degradation.nodeType === "math")
        .map(({ from, to, reason }) => ({ from, to, reason })),
    ).toEqual([
      {
        from: "preformatted.language",
        to: "preformatted",
        reason: "preformattedLanguage capability unavailable; omitting language",
      },
      {
        from: "math",
        to: "rich_text_preformatted",
        reason: "Math is emitted as preformatted/code text",
      },
    ]);
  });

  it("emits inline math as code text with an honest degradation reason", async () => {
    const result = await convert("Area: $x^2$", { enableMath: true, enableInlineMath: true });
    validateBlocks(result.blocks);
    expect(
      result.degradations.some(
        (d) =>
          d.nodeType === "inlineMath" && d.reason === "Math is emitted as preformatted/code text",
      ),
    ).toBe(true);
  });

  it("leaves dollar amounts alone when math is on but inline math is not", async () => {
    const prose = "Compare $200/mo versus $350/mo before you commit.";
    const result = await convert(prose, { enableMath: true });
    validateBlocks(result.blocks);
    expect(JSON.stringify(result.blocks)).toContain("$200/mo versus $350/mo");
    expect(result.text).toContain("$200/mo versus $350/mo");
    expect(result.degradations.some((d) => d.nodeType === "inlineMath")).toBe(false);
  });

  it("keeps $$…$$ math working while single-dollar spans stay literal", async () => {
    const result = await convert("Budget is $200.\n\n$$\nE = mc^2\n$$", { enableMath: true });
    validateBlocks(result.blocks);
    expect(result.text).toContain("$200");
    expect(result.text).toContain("E = mc^2");
    expect(
      result.degradations.some(
        (d) => d.nodeType === "math" && d.reason === "Math is emitted as preformatted/code text",
      ),
    ).toBe(true);
  });

  it("restores single-dollar inline math when it is opted into", async () => {
    const result = await convert("Area: $x^2$ and a $200 fee.", {
      enableMath: true,
      enableInlineMath: true,
    });
    validateBlocks(result.blocks);
    expect(result.degradations.some((d) => d.nodeType === "inlineMath")).toBe(true);
    expect(result.text).toContain("x^2");
  });

  it("uses anchor label text for inline HTML links", async () => {
    const result = await convert(`<a href="https://example.com">Click me</a>`);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") return;
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const link = section.elements.find((e) => e.type === "link");
    expect(link?.type).toBe("link");
    if (link?.type === "link") {
      expect(link.url).toBe("https://example.com");
      expect(link.text).toBe("Click me");
    }
  });

  it("routes a heading linkReference through rich_text so the URL is not dropped", async () => {
    const url = "https://example.com/manual";
    const result = await convert(`# See [docs][ref]\n\n[ref]: ${url}`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "header")).toBe(false);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const link = section.elements.find((e) => e.type === "link");
    expect(link).toEqual({ type: "link", url, text: "docs", style: { bold: true } });
    expect(result.degradations).toContainEqual({
      nodeType: "heading",
      from: "header",
      to: "rich_text.bold",
      reason:
        "Heading contains inline content unsupported by header (styles, links, images, or mentions)",
      path: "root[0]",
    });
  });

  it("keeps footnote markers in header plain text", async () => {
    const result = await convert("# Title[^a]\n\n[^a]: note");
    validateBlocks(result.blocks);
    const header = result.blocks.find((b) => b.type === "header");
    expect(header).toEqual({
      type: "header",
      text: { type: "plain_text", text: "Title[1]" },
      level: 1,
    });
    expect(result.degradations.filter((d) => d.nodeType === "heading")).toEqual([]);
  });

  it("counts heading footnote markers toward the header 150-char limit", async () => {
    const fits = "T".repeat(HEADER_TEXT_MAX_CHARS - "[1]".length);
    const overflow = `${fits}X`;
    expect(`${fits}[1]`).toHaveLength(HEADER_TEXT_MAX_CHARS);
    expect(`${overflow}[1]`).toHaveLength(HEADER_TEXT_MAX_CHARS + 1);
    const within = await convert(`# ${fits}[^a]\n\n[^a]: note`);
    const exceeded = await convert(`# ${overflow}[^a]\n\n[^a]: note`);
    validateBlocks(within.blocks);
    validateBlocks(exceeded.blocks);
    expect(within.blocks.find((b) => b.type === "header")).toEqual({
      type: "header",
      text: { type: "plain_text", text: `${fits}[1]` },
      level: 1,
    });
    expect(exceeded.blocks.some((b) => b.type === "header")).toBe(false);
    const rich = exceeded.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toEqual([
      { type: "text", text: `${overflow}[1]`, style: { bold: true } },
    ]);
    expect(exceeded.degradations).toContainEqual({
      nodeType: "heading",
      from: "header",
      to: "rich_text.bold",
      reason: "Heading exceeds 150 plain chars",
      path: "root[0]",
    });
  });

  it("routes heading inline math through rich_text so the code-text degradation is emitted", async () => {
    const result = await convert("# Area $x^2$", { enableMath: true, enableInlineMath: true });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "header")).toBe(false);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toEqual([
      { type: "text", text: "Area ", style: { bold: true } },
      { type: "text", text: "x^2", style: { bold: true, code: true } },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "heading",
        from: "header",
        to: "rich_text.bold",
        reason:
          "Heading contains inline content unsupported by header (styles, links, images, or mentions)",
        path: "root[0]",
      },
      {
        nodeType: "inlineMath",
        from: "inlineMath",
        to: "style.code",
        reason: "Math is emitted as preformatted/code text",
        path: "root[0]",
      },
    ]);
  });

  it("hoists public images from headings", async () => {
    const result = await convert(`# Title ![cat](https://example.com/cat.png)`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(result.blocks.some((b) => b.type === "image")).toBe(true);
    expect(result.degradations.some((d) => d.nodeType === "heading")).toBe(true);
  });

  it("releases budget when html emit is empty so later content fits", async () => {
    const headers = Array.from({ length: 49 }, (_, i) => `## H${String(i)}`).join("\n\n");
    const md = `${headers}\n\n<div></div>\n\nFinal para`;
    const result = await convert(md, { overflow: "degrade" });
    validateBlocks(result.blocks);
    expect(result.text).toContain("Final");
    expect(result.blocks.length).toBeLessThanOrEqual(50);
  });

  it("records degradation for heading levels above 4", async () => {
    const result = await convert("##### Deep");
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(true);
    expect(
      result.degradations.some((d) => d.nodeType === "heading" && d.reason.includes("exceeds max")),
    ).toBe(true);
  });

  it("keeps nested task list items in unicode fallback", async () => {
    const result = await convert(
      `- [ ] parent
  - [x] child`,
      { capabilities: "conservative" },
    );
    validateBlocks(result.blocks);
    const text = JSON.stringify(result.blocks);
    expect(text).toContain("parent");
    expect(text).toContain("child");
    expect(text).toContain("☑");
  });

  it("reserves budget for hoisted paragraph images", async () => {
    // 49 headers (1 block each) + paragraph with text + hoisted image would be 51
    // without image budgeting; with budgeting the image hoist falls back to text-only.
    const headers = Array.from({ length: 49 }, (_, i) => `## H${String(i)}`).join("\n\n");
    const md = `${headers}\n\nHello ![cat](https://example.com/cat.png) world`;
    const result = await convert(md, { overflow: "degrade" });
    validateBlocks(result.blocks);
    expect(result.blocks.length).toBeLessThanOrEqual(50);
    expect(result.blocks.some((b) => b.type === "image")).toBe(false);
    expect(
      result.degradations.some(
        (d) =>
          d.reason.includes("hoisted paragraph images") ||
          d.reason.includes("budget exhausted") ||
          d.nodeType === "message",
      ),
    ).toBe(true);
  });
});

describe("inline HTML styling", () => {
  async function sectionElements(md: string) {
    const result = await convert(md);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    return { elements: section.elements, result };
  }

  it("applies <b> styling to text between the split html nodes", async () => {
    const { elements } = await sectionElements("mid <b>bold</b> end");
    expect(elements).toEqual([
      { type: "text", text: "mid ", style: undefined },
      { type: "text", text: "bold", style: { bold: true } },
      { type: "text", text: " end", style: undefined },
    ]);
  });

  it("nests cross-node html styles (<i> around <b>)", async () => {
    const { elements } = await sectionElements("x <i>a <b>ab</b> c</i> y");
    expect(elements).toEqual([
      { type: "text", text: "x ", style: undefined },
      { type: "text", text: "a ", style: { italic: true } },
      { type: "text", text: "ab", style: { italic: true, bold: true } },
      { type: "text", text: " c", style: { italic: true } },
      { type: "text", text: " y", style: undefined },
    ]);
  });

  it("maps <code> spans to code style", async () => {
    const { elements } = await sectionElements("run <code>pnpm verify</code> first");
    expect(elements).toContainEqual({
      type: "text",
      text: "pnpm verify",
      style: { code: true },
    });
  });

  it("strips unknown tags without leaking fragments", async () => {
    const { elements, result } = await sectionElements("x <kbd>k</kbd> y");
    const joined = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(joined).toBe("x k y");
    expect(JSON.stringify(elements)).not.toContain("kbd");
    expect(
      result.degradations.some((d) => d.nodeType === "html" && d.reason.includes("Unrecognized")),
    ).toBe(true);
  });

  it("styles the rest of the phrasing run when a tag is left unclosed", async () => {
    const { elements } = await sectionElements("plain <b>rest of line");
    expect(elements).toEqual([
      { type: "text", text: "plain ", style: undefined },
      { type: "text", text: "rest of line", style: { bold: true } },
    ]);
  });

  it("keeps self-closing <br/> as a line break", async () => {
    const { elements } = await sectionElements("first<br/>second");
    const joined = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(joined).toBe("first\nsecond");
  });

  it("carries the open html style onto anchors", async () => {
    const { elements } = await sectionElements(
      '<b>see <a href="https://example.com">Click</a></b>',
    );
    expect(elements).toContainEqual({
      type: "link",
      url: "https://example.com",
      text: "Click",
      style: { bold: true },
    });
    expect(elements).toContainEqual({ type: "text", text: "see ", style: { bold: true } });
  });
});

describe("raw Slack entity syntax", () => {
  async function firstSectionElements(md: string) {
    const result = await convert(md);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    return { elements: section.elements, result };
  }

  it("converts <@U…> to a user element without resolvers", async () => {
    const { elements } = await firstSectionElements("hey <@U123ABC> hello");
    expect(elements).toContainEqual({ type: "user", user_id: "U123ABC", style: undefined });
    const text = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(text).toBe("hey  hello");
  });

  it("converts HTML-entity-escaped <@U…> the same way (remark decodes first)", async () => {
    const { elements } = await firstSectionElements("hey &lt;@U123ABC&gt; hello");
    expect(elements).toContainEqual({ type: "user", user_id: "U123ABC", style: undefined });
  });

  it("converts <#C…|label> to a channel element (ID wins over label)", async () => {
    const { elements } = await firstSectionElements("see <#C042|releases>");
    expect(elements).toContainEqual({ type: "channel", channel_id: "C042", style: undefined });
    expect(JSON.stringify(elements)).not.toContain("releases");
  });

  it("converts <!subteam^S…> to a usergroup element", async () => {
    const { elements } = await firstSectionElements("ping <!subteam^S99AB> team");
    expect(elements).toContainEqual({ type: "usergroup", usergroup_id: "S99AB", style: undefined });
  });

  it("converts inline <!here> to broadcast instead of mangling to '!here>'", async () => {
    const { elements } = await firstSectionElements("cc <!here> for visibility");
    expect(elements).toContainEqual({ type: "broadcast", range: "here", style: undefined });
    const joined = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(joined).not.toContain("!here");
    expect(joined).toContain("cc ");
    expect(joined).toContain(" for visibility");
  });

  it("converts a standalone <!here> line (block html path)", async () => {
    const result = await convert("<!here>");
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type !== "rich_text") throw new Error("expected rich_text");
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toContainEqual({ type: "broadcast", range: "here", style: undefined });
    expect(result.text).toContain("@here");
  });

  it("converts <!date^…> with format, url, and fallback", async () => {
    const { elements } = await firstSectionElements(
      "due <!date^1700000000^{date_short} at {time}^https://cal.example|Nov 14>",
    );
    expect(elements).toContainEqual({
      type: "date",
      timestamp: 1700000000,
      format: "{date_short} at {time}",
      url: "https://cal.example",
      fallback: "Nov 14",
      style: undefined,
    });
  });

  it.each(["javascript:alert(1)", "https:relative", "https://example.test/a b"])(
    "keeps a date token with invalid URL %j inert",
    async (url) => {
      const token = `<!date^1700000000^{date}^${url}|fallback>`;
      const result = await convert(token);
      validateBlocks(result.blocks);
      expect(JSON.stringify(result.blocks)).not.toContain('"type":"date"');
      expect(result.text).toContain(token);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          nodeType: "date",
          from: url,
          to: "text",
          reason: "Invalid Slack date URL; preserved token as text",
          details: {
            code: "invalid_date_url",
            stage: "validation",
            retryable: false,
          },
        }),
      );
    },
  );

  it("splits Slack labeled autolinks <https://url|label>", async () => {
    const { elements } = await firstSectionElements("docs: <https://example.com/a|the docs>");
    expect(elements).toContainEqual({
      type: "link",
      url: "https://example.com/a",
      text: "the docs",
      style: undefined,
    });
  });

  it("reassembles spaced Slack labeled autolinks without duplicating the link", async () => {
    const { elements } = await firstSectionElements("see <https://example.com/path|two words> end");
    const links = elements.filter((e) => e.type === "link");
    expect(links).toEqual([
      {
        type: "link",
        url: "https://example.com/path",
        text: "two words",
        style: undefined,
      },
    ]);
    const joined = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(joined).toBe("see  end");
  });

  it("keeps details/summary as a container when the body has Slack entities", async () => {
    const result = await convert("<details><summary>Title</summary>Hey <@U123ABC> body</details>", {
      capabilities: "latest",
    });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "container")).toBe(true);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    if (rich?.type === "rich_text") {
      const section = rich.elements[0];
      if (section?.type === "rich_text_section") {
        const joined = section.elements
          .filter((e) => e.type === "text")
          .map((e) => e.text)
          .join("");
        expect(joined).not.toMatch(/details|summary/i);
      }
    }
  });

  it("keeps mention style from surrounding markdown emphasis", async () => {
    const { elements } = await firstSectionElements("**<@U123ABC>**");
    expect(elements).toContainEqual({
      type: "user",
      user_id: "U123ABC",
      style: { bold: true },
    });
  });

  it("leaves non-entity angle text literal", async () => {
    const { elements } = await firstSectionElements("compare <@lowercase> and 1 < 2 ok");
    expect(elements.some((e) => e.type === "user")).toBe(false);
    const joined = elements
      .filter((e) => e.type === "text")
      .map((e) => e.text)
      .join("");
    expect(joined).toContain("<@lowercase>");
  });

  it("does not convert entities inside inline code", async () => {
    const { elements } = await firstSectionElements("use `<@U123ABC>` syntax");
    expect(elements.some((e) => e.type === "user")).toBe(false);
    expect(
      elements.some((e) => e.type === "text" && e.text === "<@U123ABC>" && e.style?.code === true),
    ).toBe(true);
  });

  it("notification fallback renders entities readably", async () => {
    const result = await convert("cc <!here> and <@U123ABC>");
    expect(result.text).toContain("@here");
    expect(result.text).toContain("@U123ABC");
  });
});
