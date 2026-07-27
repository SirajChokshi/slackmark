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
    expect(
      result.degradations.some((d) => d.nodeType === "image" && d.from === url && d.to === "link"),
    ).toBe(true);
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

  it("still discloses a URL dropped from a block child of an item", async () => {
    // A table inside a list item has no inline form on either rung, so the loss
    // here is real and both rungs must own up to it.
    const url = "https://example.com/c";
    const markdown = `- [x] item\n\n  | h |\n  | --- |\n  | [c](${url}) |`;
    const disclosed: string[] = [];
    for (const capabilities of ["latest", "conservative"] as const) {
      const result = await convert(markdown, { capabilities });
      expect(JSON.stringify(result.blocks)).not.toContain(url);
      if (
        result.degradations.some(
          (d) => d.nodeType === "link" && d.from === url && d.to === "label_only",
        )
      ) {
        disclosed.push(capabilities);
      }
    }
    expect(disclosed).toEqual(["latest", "conservative"]);
  });

  it("flags nothing for a plain task list", async () => {
    const result = await convert("- [x] done\n- [ ] todo", { capabilities: "latest" });

    expect(result.degradations).toEqual([]);
  });
});
