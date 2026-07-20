import type { Block, ContextBlock, RichTextBlock, RichTextElement } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { CONTEXT_ELEMENTS_MAX, MAX_BLOCKS_PER_MESSAGE } from "../constants.js";
import type { ConversionMessage, OverflowMode, PlainTextRenderer } from "../types.js";
import { OverflowMode as Overflow } from "../types.js";

export interface MessageAssemblerDeps {
  readonly plainText: PlainTextRenderer;
}

/**
 * Packs blocks into messages, coalesces adjacent rich_text, attaches footnotes.
 */
export class MessageAssembler {
  private readonly plainText: PlainTextRenderer;

  constructor(deps: MessageAssemblerDeps) {
    this.plainText = deps.plainText;
  }

  assemble(
    blocks: ReadonlyArray<Block>,
    ctx: ConversionContext,
    footnoteBlocks: ReadonlyArray<Block>,
  ): ReadonlyArray<ConversionMessage> {
    const coalesced = coalesceRichText(blocks);
    const withNotes = [...coalesced, ...footnoteBlocks];
    const overflow: OverflowMode = ctx.config.overflow;

    if (overflow === Overflow.Split || withNotes.length > MAX_BLOCKS_PER_MESSAGE) {
      return this.splitMessages(withNotes, ctx, overflow);
    }

    if (withNotes.length > MAX_BLOCKS_PER_MESSAGE) {
      // unreachable due to above, kept for clarity
    }

    const clipped = withNotes.slice(0, MAX_BLOCKS_PER_MESSAGE);
    if (withNotes.length > MAX_BLOCKS_PER_MESSAGE) {
      ctx.degradations.add({
        nodeType: "message",
        from: `${String(withNotes.length)} blocks`,
        to: `${String(MAX_BLOCKS_PER_MESSAGE)} blocks`,
        reason: "overflow=degrade truncated to 50 blocks",
        path: ctx.path,
      });
    }

    return [
      {
        blocks: clipped,
        text: this.plainText.renderFromBlocks(clipped),
      },
    ];
  }

  private splitMessages(
    blocks: ReadonlyArray<Block>,
    ctx: ConversionContext,
    overflow: OverflowMode,
  ): ReadonlyArray<ConversionMessage> {
    if (overflow !== Overflow.Split && blocks.length > MAX_BLOCKS_PER_MESSAGE) {
      ctx.degradations.add({
        nodeType: "message",
        from: `${String(blocks.length)} blocks`,
        to: "truncated",
        reason: "Content exceeds 50 blocks; overflow is not split",
        path: ctx.path,
      });
      const clipped = blocks.slice(0, MAX_BLOCKS_PER_MESSAGE);
      return [{ blocks: clipped, text: this.plainText.renderFromBlocks(clipped) }];
    }

    const messages: ConversionMessage[] = [];
    let current: Block[] = [];

    const flush = (): void => {
      if (current.length === 0) {
        return;
      }
      messages.push({
        blocks: current,
        text: this.plainText.renderFromBlocks(current),
      });
      current = [];
    };

    for (const block of blocks) {
      if (current.length >= MAX_BLOCKS_PER_MESSAGE) {
        flush();
      }
      current.push(block);
    }
    flush();

    if (messages.length > 1) {
      ctx.degradations.add({
        nodeType: "message",
        from: "single",
        to: `${String(messages.length)} messages`,
        reason: "Split at semantic block boundaries (50-block cap)",
        path: ctx.path,
      });
    }

    return messages.length > 0 ? messages : [{ blocks: [], text: " " }];
  }
}

/**
 * Build trailing divider + context chunks for footnotes.
 */
export function buildFootnoteBlocks(
  entries: ReadonlyArray<{ readonly n: number; readonly text: string }>,
): ReadonlyArray<Block> {
  if (entries.length === 0) {
    return [];
  }
  const blocks: Block[] = [{ type: "divider" }];
  const elements: ContextBlock["elements"][number][] = [];
  for (const e of entries) {
    elements.push({
      type: "mrkdwn",
      text: `[${String(e.n)}] ${e.text}`.slice(0, 3000),
    });
  }
  for (let i = 0; i < elements.length; i += CONTEXT_ELEMENTS_MAX) {
    const chunk = elements.slice(i, i + CONTEXT_ELEMENTS_MAX);
    blocks.push({ type: "context", elements: chunk });
  }
  return blocks;
}

function coalesceRichText(blocks: ReadonlyArray<Block>): Block[] {
  const out: Block[] = [];
  let pending: RichTextElement[] | undefined;

  const flushPending = (): void => {
    if (pending === undefined || pending.length === 0) {
      pending = undefined;
      return;
    }
    const block: RichTextBlock = { type: "rich_text", elements: pending };
    out.push(block);
    pending = undefined;
  };

  for (const block of blocks) {
    if (block.type === "rich_text" && isCoalescable(block)) {
      if (pending === undefined) {
        pending = [...block.elements];
      } else {
        pending.push(...block.elements);
      }
    } else {
      flushPending();
      out.push(block);
    }
  }
  flushPending();
  return out;
}

function isCoalescable(block: RichTextBlock): boolean {
  // Only coalesce pure section flow; leave lists/quotes/preformatted alone as unit
  return block.elements.every((e) => e.type === "rich_text_section");
}
