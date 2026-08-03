import { assertNever } from "../assert-never.js";
import type {
  Block,
  DataTableBlock,
  RichTextBlock,
  RichTextElement,
  TableBlock,
} from "../blocks/types.js";
import { tableCellCharCount } from "../blocks/table-cell.js";
import { StandardBudgetLedger } from "../budget/standard-budget-ledger.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { throwIfOperationEnded } from "../budget/operation-scope.js";
import {
  CONTEXT_ELEMENTS_MAX,
  MAX_BLOCKS_PER_MESSAGE,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
} from "../constants.js";
import type {
  BudgetClaim,
  ConversionMessage,
  DegradationCollector,
  PlainTextRenderer,
} from "../types.js";
import { sliceRequiredGraphemeSafe } from "../utf16.js";
import { OverflowMode as Overflow } from "../types.js";

import { renderNotificationText } from "./text-fallback.js";

export interface MessageAssemblerDeps {
  readonly notificationText: PlainTextRenderer | undefined;
}

/**
 * Packs blocks into messages, coalesces adjacent rich_text, attaches footnotes.
 */
export class MessageAssembler {
  private readonly notificationText: PlainTextRenderer | undefined;

  constructor(deps: MessageAssemblerDeps) {
    this.notificationText = deps.notificationText;
  }

  assemble(
    blocks: ReadonlyArray<Block>,
    ctx: ConversionContext,
    footnoteBlocks: ReadonlyArray<Block>,
  ): ReadonlyArray<ConversionMessage> {
    const coalesced = coalesceRichText(blocks);

    if (ctx.config.overflow === Overflow.Split) {
      return this.splitMessages([...coalesced, ...footnoteBlocks], ctx);
    }

    // Degrade: reserve trailing slots for footnotes so they are not sliced off.
    const noteCount = footnoteBlocks.length;
    const bodyCap = Math.max(0, MAX_BLOCKS_PER_MESSAGE - noteCount);
    const clippedBody = coalesced.slice(0, bodyCap);
    if (coalesced.length > bodyCap) {
      ctx.degradations.add({
        nodeType: "message",
        from: `${String(coalesced.length)} body blocks`,
        to: `${String(bodyCap)} body blocks`,
        reason:
          noteCount > 0
            ? `overflow=degrade truncated body to reserve ${String(noteCount)} footnote blocks`
            : "overflow=degrade truncated to 50 blocks",
        path: ctx.path,
      });
    }

    let notes = footnoteBlocks;
    if (notes.length > MAX_BLOCKS_PER_MESSAGE) {
      notes = footnoteBlocks.slice(0, MAX_BLOCKS_PER_MESSAGE);
      ctx.degradations.add({
        nodeType: "footnote",
        from: `${String(footnoteBlocks.length)} footnote blocks`,
        to: `${String(MAX_BLOCKS_PER_MESSAGE)} footnote blocks`,
        reason: "Footnote blocks alone exceed 50; truncated",
        path: ctx.path,
      });
    }

    const finalBlocks = [...clippedBody, ...notes];
    return [this.toMessage(finalBlocks, ctx)];
  }

  private splitMessages(
    blocks: ReadonlyArray<Block>,
    ctx: ConversionContext,
  ): ReadonlyArray<ConversionMessage> {
    const messages: ConversionMessage[] = [];
    let current: Block[] = [];
    let ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);

    const flush = (): void => {
      if (current.length === 0) {
        return;
      }
      messages.push(this.toMessage(current, ctx));
      current = [];
      ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
    };

    for (const block of blocks) {
      const claim = claimForBlock(block);
      if (!ledger.tryReserveClaim(claim)) {
        flush();
        if (!ledger.tryReserveClaim(claim)) {
          // Single block exceeds an empty message budget (e.g. oversized table) — omit.
          ctx.degradations.add({
            nodeType: "message",
            from: block.type,
            to: "omitted",
            reason: "Block exceeds per-message budget; omitted",
            path: ctx.path,
          });
          continue;
        }
      }
      current.push(block);
    }
    flush();

    if (messages.length > 1) {
      ctx.degradations.add({
        nodeType: "message",
        from: "single",
        to: `${String(messages.length)} messages`,
        reason: "Split at semantic block boundaries (per-message budgets)",
        path: ctx.path,
      });
    }

    return messages.length > 0 ? messages : [{ blocks: [], text: " " }];
  }

  private toMessage(blocks: ReadonlyArray<Block>, ctx: ConversionContext): ConversionMessage {
    let raw: string;
    try {
      raw = renderNotificationText(blocks, ctx, this.notificationText);
    } catch (error) {
      throwIfOperationEnded(ctx.config.operation, "notification");
      throw error;
    }
    throwIfOperationEnded(ctx.config.operation, "notification");
    if (raw.length <= MESSAGE_TEXT_SAFETY_MAX_CHARS) {
      return { blocks, text: raw };
    }
    const text = sliceRequiredGraphemeSafe(raw, MESSAGE_TEXT_SAFETY_MAX_CHARS);
    ctx.degradations.add({
      nodeType: "message",
      from: `${String(raw.length)} text chars`,
      to: `${String(text.length)} text chars`,
      reason: "Notification text truncated to 40k safety limit",
      path: ctx.path,
    });
    return { blocks, text };
  }
}

/**
 * Build trailing divider + context chunks for footnotes.
 */
export function buildFootnoteBlocks(
  entries: ReadonlyArray<{ readonly n: number; readonly text: string }>,
  degradations?: DegradationCollector,
): ReadonlyArray<Block> {
  if (entries.length === 0) {
    return [];
  }
  const blocks: Block[] = [{ type: "divider" }];
  const elements: ContextBlockElements = [];
  for (const e of entries) {
    const note = `[${String(e.n)}] ${e.text}`;
    if (note.length > SECTION_TEXT_MAX_CHARS) {
      const text = sliceRequiredGraphemeSafe(note, SECTION_TEXT_MAX_CHARS);
      degradations?.add({
        nodeType: "footnote",
        from: `${String(note.length)} chars`,
        to: `${String(text.length)} chars`,
        reason: "Footnote context text truncated to 3000-char limit",
        path: "footnote",
      });
      elements.push({ type: "mrkdwn", text });
    } else {
      elements.push({ type: "mrkdwn", text: note });
    }
  }
  for (let i = 0; i < elements.length; i += CONTEXT_ELEMENTS_MAX) {
    const chunk = elements.slice(i, i + CONTEXT_ELEMENTS_MAX);
    blocks.push({ type: "context", elements: chunk });
  }
  return blocks;
}

type ContextBlockElements = Array<{ type: "mrkdwn"; text: string }>;

function claimForBlock(block: Block): BudgetClaim {
  switch (block.type) {
    case "data_visualization":
      return { blocks: 1, chart: true };
    case "markdown":
      return { blocks: 1, markdownChars: block.text.length };
    case "table":
      return { blocks: 1, tableChars: countEmittedTableChars(block) };
    case "data_table":
      return { blocks: 1, dataTableChars: countEmittedTableChars(block) };
    case "container":
      return { blocks: 1, tableChars: countContainerTableChars(block) };
    case "rich_text":
    case "header":
    case "divider":
    case "section":
    case "image":
    case "context":
      return { blocks: 1 };
    default:
      return assertNever(block);
  }
}

function countContainerTableChars(block: Extract<Block, { type: "container" }>): number {
  let total = 0;
  for (const child of block.child_blocks) {
    if (child.type === "table") {
      total += countEmittedTableChars(child);
    }
  }
  return total;
}

function countEmittedTableChars(block: TableBlock | DataTableBlock): number {
  let total = 0;
  for (const row of block.rows) {
    for (const cell of row) {
      total += tableCellCharCount(cell);
    }
  }
  return total;
}

/**
 * How many blocks `blocks` adds to a message whose last block is `previous`, once
 * {@link MessageAssembler.assemble} has merged adjacent rich_text sections.
 *
 * Emission reserves one block per source node before it knows what the node produces, so
 * without this a run of 60 paragraphs exhausts the 50-block budget even though it
 * coalesces into a single block. The converter reconciles the reservation against this
 * count so the budget tracks what is actually emitted.
 */
export function coalescedBlockCount(
  previous: Block | undefined,
  blocks: ReadonlyArray<Block>,
): number {
  let count = 0;
  let tail = previous;
  for (const block of blocks) {
    if (!mergesIntoTail(tail, block)) {
      count += 1;
    }
    tail = block;
  }
  return count;
}

function mergesIntoTail(tail: Block | undefined, next: Block): boolean {
  return (
    tail?.type === "rich_text" &&
    next.type === "rich_text" &&
    isCoalescable(tail) &&
    isCoalescable(next)
  );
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
