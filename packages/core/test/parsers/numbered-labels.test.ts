import { describe, expect, it } from "vitest";

import type { Block, RichTextBlock, RichTextList } from "../../src/blocks/types.js";
import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

async function convertValidated(markdown: string) {
  const result = await convert(markdown);
  validateBlocks(result.blocks);
  assertJsonWireStable(result.blocks, result.text);
  return result;
}

function allRichTextLists(blocks: ReadonlyArray<Block>): RichTextList[] {
  return blocks.flatMap((block) =>
    block.type === "rich_text"
      ? block.elements.filter((el): el is RichTextList => el.type === "rich_text_list")
      : [],
  );
}

function listSummary(blocks: ReadonlyArray<Block>) {
  return allRichTextLists(blocks).map((list) => ({
    style: list.style,
    indent: list.indent,
    offset: list.offset,
    items: list.elements.map((s) =>
      s.elements.map((e) => (e.type === "text" ? e.text : "")).join(""),
    ),
  }));
}

function firstRichTextBlock(blocks: ReadonlyArray<Block>): RichTextBlock {
  const block = blocks[0];
  if (block?.type !== "rich_text") {
    throw new Error("expected leading rich_text block");
  }
  return block;
}

const bullet = (items: string[], indent = 0) => ({
  style: "bullet" as const,
  indent,
  offset: undefined,
  items,
});
const ordered = (items: string[], indent = 0, offset?: number) => ({
  style: "ordered" as const,
  indent,
  offset,
  items,
});

describe("numbered labels vs ordered lists", () => {
  it("keeps bullet items starting with non-sequential IDs after a paragraph as flat bullet text", async () => {
    const result = await convertValidated(`**Onboarding (12)**, oldest first:
- 968. Dentistry of Mountain View, 176 days since created
- 1064. Orcutt Hills Dental Studio, 107 days
- 1074. Comfort Dental Providence, 98 days`);

    expect(listSummary(result.blocks)).toEqual([
      bullet([
        "968. Dentistry of Mountain View, 176 days since created",
        "1064. Orcutt Hills Dental Studio, 107 days",
        "1074. Comfort Dental Providence, 98 days",
      ]),
    ]);
    expect(result.text).toBe(`Onboarding (12), oldest first:
• 968. Dentistry of Mountain View, 176 days since created
• 1064. Orcutt Hills Dental Studio, 107 days
• 1074. Comfort Dental Providence, 98 days`);
  });

  it.each([
    [
      "- 968. Dentistry of Mountain View\n- 1064. Orcutt Hills Dental Studio",
      ["968. Dentistry of Mountain View", "1064. Orcutt Hills Dental Studio"],
    ],
    [
      "Header line\n\n- 968. Dentistry of Mountain View\n- 1064. Orcutt Hills Dental Studio",
      ["968. Dentistry of Mountain View", "1064. Orcutt Hills Dental Studio"],
    ],
    ["- 1. First\n- 2. Second", ["1. First", "2. Second"]],
    ["- 968) Label\n- 1064) Second label", ["968) Label", "1064) Second label"]],
    ["- 968. Parent\n  1064. Continuation", ["968. Parent\n1064. Continuation"]],
    ["- 1. First\n  2. Second\n  3. Third", ["1. First\n2. Second\n3. Third"]],
    ["- 968. [ ] Dentistry\n- 1064. [x] Orcutt", ["968. [ ] Dentistry", "1064. [x] Orcutt"]],
  ])("keeps same-line numbered bullet items flat for %j", async (markdown, items) => {
    const result = await convertValidated(markdown);
    expect(listSummary(result.blocks)).toEqual([bullet(items)]);
  });

  it("peels a same-line bullet label while keeping an indented ordered sublist on the next line", async () => {
    const result = await convertValidated("- 968. Parent\n  1. child one\n  2. child two");
    expect(listSummary(result.blocks)).toEqual([
      bullet(["968. Parent"]),
      ordered(["child one", "child two"], 1),
    ]);
  });

  it("keeps nested bullet items with same-line numbered labels at their bullet indent", async () => {
    const result = await convertValidated("- group\n  - 968. Dentistry\n  - 1. First");
    expect(listSummary(result.blocks)).toEqual([
      bullet(["group"]),
      bullet(["968. Dentistry", "1. First"], 1),
    ]);
  });

  it.each([
    "968. Dentistry of Mountain View\n1064. Orcutt Hills Dental Studio",
    "968. Dentistry of Mountain View",
    "007. Bond\n008. Double-O",
    "968. [ ] Task one\n1064. [x] Task two",
  ])("keeps bare numbered label %j as literal section text without renumbering", async (source) => {
    const result = await convertValidated(source);
    expect(allRichTextLists(result.blocks)).toEqual([]);
    expect(firstRichTextBlock(result.blocks).elements).toEqual([
      { type: "rich_text_section", elements: [{ type: "text", text: source, style: undefined }] },
    ]);
    expect(result.text).toBe(source);
  });

  it("does not rewrite a non-sequential bare line after 1. to 2.", async () => {
    const result = await convertValidated(
      "**Onboarding (12)**, oldest first:\n1. First Practice\n1064. Orcutt Hills Dental Studio",
    );
    expect(allRichTextLists(result.blocks)).toEqual([]);
    expect(result.text).toBe(
      "Onboarding (12), oldest first:\n1. First Practice\n1064. Orcutt Hills Dental Studio",
    );
  });

  it("keeps quoted numbered labels and admonitions as quote text without list degradation", async () => {
    const quoted = await convertValidated("> 968. Dentistry\n> 1064. Orcutt");
    expect(quoted.text).toBe("968. Dentistry\n1064. Orcutt");
    expect(quoted.degradations).toEqual([]);

    const note = await convertValidated("> [!NOTE]\n> 1. Dentistry\n> 1064. Orcutt");
    expect(note.text).toBe("📝Note\n\n1. Dentistry\n1064. Orcutt");
    expect(note.degradations).toEqual([]);
  });

  it("preserves leading zeros and Slack labeled links inside demoted numbered labels", async () => {
    const result = await convertValidated(
      "007. <https://example.com|Dentistry of Mountain View>\n1064. Orcutt Hills",
    );
    expect(firstRichTextBlock(result.blocks).elements).toEqual([
      {
        type: "rich_text_section",
        elements: [
          { type: "text", text: "007. ", style: undefined },
          {
            type: "link",
            url: "https://example.com",
            text: "Dentistry of Mountain View",
            style: undefined,
          },
          { type: "text", text: "\n1064. Orcutt Hills", style: undefined },
        ],
      },
    ]);
  });

  it.each([
    ["1. First\n2. Second\n3. Third", [ordered(["First", "Second", "Third"])]],
    ["1. First\n1. Second", [ordered(["First", "Second"])]],
    ["1. Single item", [ordered(["Single item"])]],
    [
      "3. alpha\n   1. nested\n4. beta",
      [ordered(["alpha"], 0, 2), ordered(["nested"], 1), ordered(["beta"], 0, 3)],
    ],
    ["- parent\n  1. child", [bullet(["parent"]), ordered(["child"], 1)]],
    ["-\n  1. child", [bullet([" "]), ordered(["child"], 1)]],
  ])("preserves valid ordered list %j", async (markdown, expected) => {
    const result = await convertValidated(markdown);
    expect(listSummary(result.blocks)).toEqual(expected);
  });
});
