import { describe, expect, it } from "vitest";

import { convert } from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

// CommonMark: "If there are several matching definitions, the first one takes
// precedence" (link reference definitions). mdast-util-to-hast applies the
// same first-wins rule to GFM footnote definitions.

describe("duplicate reference definitions (first one wins)", () => {
  it("link reference uses the first matching definition", async () => {
    const md = [
      "[label][r]",
      "",
      "[r]: https://first.example/one",
      "",
      "[r]: https://second.example/two",
    ].join("\n");
    const result = await convert(md);
    validateBlocks(result.blocks);
    const rich = result.blocks.find((b) => b.type === "rich_text");
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") return;
    const section = rich.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    const link = section.elements.find((e) => e.type === "link");
    expect(link?.type).toBe("link");
    if (link?.type !== "link") return;
    expect(link.url).toBe("https://first.example/one");
    expect(result.degradations.some((d) => d.nodeType === "definition")).toBe(true);
  });

  it("image reference uses the first matching definition", async () => {
    const md = [
      "![pic][img]",
      "",
      "[img]: https://first.example/a.png",
      "",
      "[img]: https://second.example/b.png",
    ].join("\n");
    const result = await convert(md);
    validateBlocks(result.blocks);
    const image = result.blocks.find((b) => b.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image") return;
    expect(image.image_url).toBe("https://first.example/a.png");
  });

  it("footnote uses the first definition body and flags the ignored duplicate", async () => {
    const md = ["text[^n]", "", "[^n]: first body", "", "[^n]: second body"].join("\n");
    const result = await convert(md);
    validateBlocks(result.blocks);
    const context = result.blocks.find((b) => b.type === "context");
    expect(context?.type).toBe("context");
    if (context?.type !== "context") return;
    const note = context.elements[0];
    if (note?.type !== "mrkdwn") throw new Error("expected mrkdwn note");
    expect(note.text).toContain("first body");
    expect(note.text).not.toContain("second body");
    expect(result.degradations.some((d) => d.nodeType === "footnoteDefinition")).toBe(true);
  });

  it("single definitions emit no duplicate degradation", async () => {
    const md = ["[a][r] and b[^n]", "", "[r]: https://example.com/x", "", "[^n]: only body"].join(
      "\n",
    );
    const result = await convert(md);
    validateBlocks(result.blocks);
    expect(
      result.degradations.some(
        (d) => d.nodeType === "definition" || d.nodeType === "footnoteDefinition",
      ),
    ).toBe(false);
  });
});
