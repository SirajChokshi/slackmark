import { describe, expect, it } from "vitest";

import type { Block, RichTextBlock, RichTextSection } from "../../src/blocks/types.js";
import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

describe("coalesced paragraph sections", () => {
  it("keeps a Slack-visible newline between paragraphs separated by a blank line", async () => {
    const result = await convertValidated(`Here's that version, scoped to the last 6 hours:

**Before** (in the Review qualification criteria):
> - item one`);

    const rich = leadingRichText(result.blocks);
    expect(sectionTexts(rich)).toEqual([
      "Here's that version, scoped to the last 6 hours:\n",
      "Before (in the Review qualification criteria):",
    ]);
    expect(sectionsOf(rich)[1]?.elements[0]).toEqual({
      type: "text",
      text: "Before",
      style: { bold: true },
    });
    expect(result.blocks).toHaveLength(2);
  });

  it("puts a break after every merged section except the last", async () => {
    const result = await convertValidated("one\n\ntwo\n\nthree");
    expect(sectionTexts(leadingRichText(result.blocks))).toEqual(["one\n", "two\n", "three"]);
  });

  it("does not double a paragraph that already ends in a soft break", async () => {
    const result = await convertValidated("alpha<br>\n\n**Before**");
    expect(sectionTexts(leadingRichText(result.blocks))[0]).toBe("alpha\n");
  });

  it("keeps a break when a deep heading coalesces with the next paragraph", async () => {
    const result = await convertValidated("##### Deep\n\n**Before**");
    const rich = leadingRichText(result.blocks);
    expect(sectionTexts(rich)).toEqual(["Deep\n", "Before"]);
    expect(sectionsOf(rich)[1]?.elements[0]).toEqual({
      type: "text",
      text: "Before",
      style: { bold: true },
    });
  });
});

async function convertValidated(markdown: string) {
  const result = await convert(markdown);
  validateBlocks(result.blocks);
  assertJsonWireStable(result.blocks, result.text);
  return result;
}

function leadingRichText(blocks: ReadonlyArray<Block>): RichTextBlock {
  const first = blocks[0];
  if (first?.type !== "rich_text") {
    throw new Error("expected leading rich_text");
  }
  return first;
}

function sectionsOf(block: RichTextBlock): RichTextSection[] {
  return block.elements.map((element) => {
    if (element.type !== "rich_text_section") {
      throw new Error(`expected rich_text_section, got ${element.type}`);
    }
    return element;
  });
}

function sectionTexts(block: RichTextBlock): string[] {
  return sectionsOf(block).map((section) =>
    section.elements.map((inline) => (inline.type === "text" ? inline.text : "")).join(""),
  );
}
