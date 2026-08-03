import { describe, expect, it } from "vitest";

import type { Block } from "../../src/blocks/types.js";
import { CONTEXT_ELEMENTS_MAX, MAX_BLOCKS_PER_MESSAGE } from "../../src/constants.js";
import { convert, convertToMessages } from "../../src/index.js";
import type { ConversionMessage } from "../../src/types.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

const FOOTER_LENGTHS = [3, 50, 51] as const;
const NOTE_TOKEN_RE = /note-\d{3}/g;

describe("footnote footer budgets", () => {
  it.each(FOOTER_LENGTHS)(
    "keeps a %i-block footer grouped in split mode and clips it explicitly in degrade mode",
    async (footerLength) => {
      const entryCount = (footerLength - 1) * CONTEXT_ELEMENTS_MAX;
      const { markdown, noteTokens } = footnoteDocument(entryCount);

      const split = await convertToMessages(markdown, { overflow: "split" });
      expectMessagesValid(split.messages);
      expect(split.messages[0]?.blocks).toHaveLength(MAX_BLOCKS_PER_MESSAGE - 1);
      expect(split.messages[1]?.blocks[0]?.type).toBe("divider");
      expect(split.messages[1]?.blocks).toHaveLength(
        Math.min(footerLength, MAX_BLOCKS_PER_MESSAGE),
      );
      expect(footerBlocks(split.messages)).toHaveLength(footerLength);
      expect(noteTokensIn(footerBlocks(split.messages))).toEqual(noteTokens);

      const degraded = await convert(markdown, { overflow: "degrade" });
      expect(degraded.text.trim().length).toBeGreaterThan(0);
      validateBlocks(degraded.blocks);
      const retainedFooter = degraded.blocks.filter(isFooterBlock);
      const retainedLength = Math.min(footerLength, MAX_BLOCKS_PER_MESSAGE);
      const retainedNotes = (retainedLength - 1) * CONTEXT_ELEMENTS_MAX;
      expect(retainedFooter).toHaveLength(retainedLength);
      expect(noteTokensIn(retainedFooter)).toEqual(noteTokens.slice(0, retainedNotes));
      expect(
        degraded.degradations.some(
          (degradation) =>
            degradation.nodeType === "footnote" &&
            degradation.from === `${String(footerLength)} footnote blocks` &&
            degradation.to === `${String(MAX_BLOCKS_PER_MESSAGE)} footnote blocks`,
        ),
      ).toBe(footerLength > MAX_BLOCKS_PER_MESSAGE);
    },
  );
});

function footnoteDocument(entryCount: number): {
  readonly markdown: string;
  readonly noteTokens: ReadonlyArray<string>;
} {
  const headers = Array.from(
    { length: MAX_BLOCKS_PER_MESSAGE - 2 },
    (_, index) => `## H${String(index)}`,
  );
  const noteTokens = Array.from(
    { length: entryCount },
    (_, index) => `note-${String(index).padStart(3, "0")}`,
  );
  const references = noteTokens.map((_, index) => `[^n${String(index)}]`).join(" ");
  const definitions = noteTokens
    .map((token, index) => `[^n${String(index)}]: ${token}`)
    .join("\n\n");
  return {
    markdown: [...headers, references, definitions].join("\n\n"),
    noteTokens,
  };
}

function expectMessagesValid(messages: ReadonlyArray<ConversionMessage>): void {
  for (const message of messages) {
    expect(message.text.trim().length).toBeGreaterThan(0);
    validateBlocks(message.blocks);
  }
}

function footerBlocks(messages: ReadonlyArray<ConversionMessage>): ReadonlyArray<Block> {
  return messages.flatMap((message) => message.blocks).filter(isFooterBlock);
}

function isFooterBlock(block: Block): boolean {
  return block.type === "divider" || block.type === "context";
}

function noteTokensIn(blocks: ReadonlyArray<Block>): ReadonlyArray<string> {
  return JSON.stringify(blocks).match(NOTE_TOKEN_RE) ?? [];
}
