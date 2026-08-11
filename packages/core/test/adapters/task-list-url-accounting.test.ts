// Task list items carry inline links on both rungs. Originally found by grammar
// fuzzing (generator seeds 565, 570, 622, 669, 670) as a silent URL loss, then
// disclosed as a degradation, and now preserved: Slack renders `[label](url)` in
// a markdown block, and a rich_text section holds real link elements.
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

const URL = "https://example.com/manual";

describe("task list items carry the inline content they can represent", () => {
  it("keeps a link in the markdown-block rung, with nothing to disclose", async () => {
    const result = await convert(`- [x] see [the manual](${URL})`, { capabilities: "latest" });

    expect(result.blocks).toEqual([{ type: "markdown", text: `- [x] see [the manual](${URL})` }]);
    expect(result.degradations).toEqual([]);
  });

  it("keeps a link as a real link element in the unicode-checkbox rung", async () => {
    const result = await convert(`- [x] see [the manual](${URL})`, {
      capabilities: "conservative",
    });

    const [block] = result.blocks;
    expect(block).toEqual({
      type: "rich_text",
      elements: [
        {
          type: "rich_text_list",
          style: "bullet",
          indent: 0,
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "☑ " },
                { type: "text", text: "see " },
                { type: "link", url: URL, text: "the manual" },
              ],
            },
          ],
        },
      ],
    });
    // Only the checkbox rendering is degraded here; the link is intact.
    expect(result.degradations.map((d) => d.to)).toEqual(["rich_text_list.unicode_checkbox"]);
  });

  it("resolves a reference link rather than dropping it", async () => {
    const result = await convert(`- [x] see [the manual][m]\n\n[m]: ${URL}`, {
      capabilities: "latest",
    });

    expect(JSON.stringify(result.blocks)).toContain(URL);
    expect(result.degradations).toEqual([]);
  });

  it("keeps inline emphasis and code the markdown block renders natively", async () => {
    const result = await convert("- [x] **bold** and `code` and ~~gone~~", {
      capabilities: "latest",
    });

    expect(result.blocks).toEqual([
      { type: "markdown", text: "- [x] **bold** and `code` and ~~gone~~" },
    ]);
    expect(result.degradations).toEqual([]);
  });

  it("keeps an image URL but says the markdown rung renders it as a link", async () => {
    const url = "https://example.com/d.png";
    const result = await convert(`- [ ] ![diagram](${url})`, { capabilities: "latest" });

    expect(JSON.stringify(result.blocks)).toContain(url);
    expect(result.degradations).toEqual([
      {
        nodeType: "image",
        from: url,
        to: "link",
        reason: "Slack renders images in a markdown block as link text",
        path: "root[0]",
      },
    ]);
  });

  it("notes a quote-wrapped nested-list image once, not once per walk", async () => {
    // A quote is a non-list item child that can still contain a list.
    // Collecting URLs on the quote and again on the nested list used to emit
    // the same image→link note twice.
    const url = "https://example.com/quoted-nested.png";
    const imageNote = {
      nodeType: "image",
      from: url,
      to: "link",
      reason: "Slack renders images in a markdown block as link text",
      path: "root[0]",
    };
    const quoted = await convert(`- [ ] review\n\n  > ![diagram](${url})`, {
      capabilities: "latest",
    });
    const quotedList = await convert(`- [ ] review\n\n  > - ![diagram](${url})`, {
      capabilities: "latest",
    });

    expect(JSON.stringify(quoted.blocks)).toContain(url);
    expect(JSON.stringify(quotedList.blocks)).toContain(url);
    expect(quoted.degradations).toEqual([imageNote]);
    expect(quotedList.degradations).toEqual([imageNote]);
  });

  it("keeps separate paragraphs in markdown and readable spacing in rich_text", async () => {
    const markdown = await convert("- [x] alpha\n\n  beta", { capabilities: "latest" });
    const richText = await convert("- [x] alpha\n\n  beta", { capabilities: "conservative" });

    expect(markdown.blocks).toEqual([{ type: "markdown", text: "- [x] alpha\n\n  beta" }]);
    expect(JSON.stringify(richText.blocks)).toContain("alpha beta");
    expect(JSON.stringify(richText.blocks)).not.toContain("alphabeta");
  });

  it("says the same about a reference image, which renders identically", async () => {
    // A reference carries an identifier rather than a url, so the URL walk used to
    // miss it: the same `![alt](url)` reached the output with no note attached.
    const url = "https://example.com/d.png";
    const direct = await convert(`- [ ] ![diagram](${url})`, { capabilities: "latest" });
    const reference = await convert(`- [ ] ![diagram][IMG]\n\n[IMG]: ${url}`, {
      capabilities: "latest",
    });

    expect(reference.blocks).toEqual(direct.blocks);
    expect(reference.degradations).toEqual(direct.degradations);
  });

  it("says nothing about a reference image with no definition", async () => {
    // With nothing to resolve, GFM never makes an imageReference — the source stays
    // literal text. No image is rendered, so no fidelity is lost and none is reported.
    const result = await convert("- [ ] ![diagram][MISSING]", { capabilities: "latest" });

    expect(result.blocks).toEqual([
      { type: "markdown", text: "- [ ] !\\[diagram\\]\\[MISSING\\]" },
    ]);
    expect(result.degradations).toEqual([]);
  });

  it("hoists an image into a real image block on the rich_text rung", async () => {
    const url = "https://example.com/d.png";
    const result = await convert(`- [ ] ![diagram](${url})`, { capabilities: "conservative" });

    expect(result.blocks).toContainEqual({
      type: "image",
      image_url: url,
      alt_text: "diagram",
    });
  });

  it("keeps a table link in markdown and discloses its rich_text fallback loss", async () => {
    const url = "https://example.com/c";
    const markdown = `- [x] item\n\n  | h |\n  | --- |\n  | [c](${url}) |`;
    const disclosed: string[] = [];
    for (const capabilities of ["latest", "conservative"] as const) {
      const result = await convert(markdown, { capabilities });
      expect(JSON.stringify(result.blocks).includes(url)).toBe(capabilities === "latest");
      if (
        result.degradations.some(
          (d) => d.nodeType === "link" && d.from === url && d.to === "label_only",
        )
      ) {
        disclosed.push(capabilities);
      }
    }
    expect(disclosed).toEqual(["conservative"]);
  });

  it("accounts for reference URLs in a table flattened by the unicode fallback", async () => {
    const linkUrl = "https://example.com/reference-link";
    const imageUrl = "https://example.com/reference-image.png";
    const result = await convert(
      [
        "- [x] item",
        "",
        "  | h |",
        "  | --- |",
        "  | [label][link] ![alt][image] |",
        "",
        `[link]: ${linkUrl}`,
        `[image]: ${imageUrl}`,
      ].join("\n"),
      { capabilities: "conservative" },
    );

    expect(result.blocks).toEqual([
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_list",
            style: "bullet",
            elements: [
              {
                type: "rich_text_section",
                elements: [
                  { type: "text", text: "☑ " },
                  { type: "text", text: "item h\nlabel alt", style: undefined },
                ],
              },
            ],
            indent: 0,
            offset: undefined,
          },
        ],
      },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "listItem",
        from: "table",
        to: "text",
        reason: "rich_text_list task item cannot nest block children; flattened to text",
        path: "root[0]",
      },
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Block child of task list item flattened into text; URL dropped",
        path: "root[0]",
      },
      {
        nodeType: "image",
        from: imageUrl,
        to: "label_only",
        reason: "Block child of task list item flattened into text; URL dropped",
        path: "root[0]",
      },
      {
        nodeType: "list",
        from: "markdown.task_list",
        to: "rich_text_list.unicode_checkbox",
        reason: "markdownBlock capability unavailable",
        path: "root[0]",
      },
    ]);
  });

  it("flags nothing for a plain task list", async () => {
    const result = await convert("- [x] done\n- [ ] todo", { capabilities: "latest" });

    expect(result.degradations).toEqual([]);
  });
});
