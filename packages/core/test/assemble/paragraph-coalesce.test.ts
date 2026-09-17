import { describe, expect, it } from "vitest";

import type { RichTextSection } from "../../src/blocks/types.js";
import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

describe("coalesced paragraph sections", () => {
  it("keeps a Slack-visible newline between paragraphs separated by a blank line", async () => {
    const markdown = `Here's that version, scoped to the last 6 hours:

**Before** (in the Review qualification criteria):
> - item one`;

    const result = await convert(markdown);
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);

    const first = result.blocks[0];
    expect(first?.type).toBe("rich_text");
    if (first?.type !== "rich_text") {
      throw new Error("expected leading rich_text");
    }
    expect(first.elements).toHaveLength(2);

    const lead = first.elements[0];
    const next = first.elements[1];
    expect(lead?.type).toBe("rich_text_section");
    expect(next?.type).toBe("rich_text_section");
    if (lead?.type !== "rich_text_section" || next?.type !== "rich_text_section") {
      throw new Error("expected coalesced paragraph sections");
    }

    expect(sectionText(lead)).toBe("Here's that version, scoped to the last 6 hours:\n");
    expect(next.elements[0]).toEqual({ type: "text", text: "Before", style: { bold: true } });
    expect(sectionText(next).endsWith("\n")).toBe(false);
    expect(result.blocks).toHaveLength(2);
  });

  it("puts a break after every merged section except the last", async () => {
    const result = await convert("one\n\ntwo\n\nthree");
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);

    const rich = result.blocks[0];
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") {
      throw new Error("expected rich_text");
    }
    expect(rich.elements.map((element) => element.type)).toEqual([
      "rich_text_section",
      "rich_text_section",
      "rich_text_section",
    ]);
    const sections = rich.elements.filter(
      (element): element is RichTextSection => element.type === "rich_text_section",
    );
    expect(sections.map((section) => sectionText(section))).toEqual(["one\n", "two\n", "three"]);
  });

  it("does not double a paragraph that already ends in a soft break", async () => {
    const result = await convert("alpha<br>\n\n**Before**");
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);

    const rich = result.blocks[0];
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") {
      throw new Error("expected rich_text");
    }
    expect(rich.elements).toHaveLength(2);
    const lead = rich.elements[0];
    expect(lead?.type).toBe("rich_text_section");
    if (lead?.type !== "rich_text_section") {
      throw new Error("expected section");
    }
    expect(sectionText(lead)).toBe("alpha\n");
  });

  it("keeps a break when a deep heading coalesces with the next paragraph", async () => {
    const result = await convert("##### Deep\n\n**Before**");
    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);

    const rich = result.blocks[0];
    expect(rich?.type).toBe("rich_text");
    if (rich?.type !== "rich_text") {
      throw new Error("expected rich_text");
    }
    expect(rich.elements).toHaveLength(2);
    const lead = rich.elements[0];
    const next = rich.elements[1];
    expect(lead?.type).toBe("rich_text_section");
    expect(next?.type).toBe("rich_text_section");
    if (lead?.type !== "rich_text_section" || next?.type !== "rich_text_section") {
      throw new Error("expected coalesced heading and paragraph");
    }
    expect(sectionText(lead)).toBe("Deep\n");
    expect(next.elements[0]).toEqual({ type: "text", text: "Before", style: { bold: true } });
  });
});

function sectionText(section: RichTextSection): string {
  return section.elements.map((inline) => (inline.type === "text" ? inline.text : "")).join("");
}
