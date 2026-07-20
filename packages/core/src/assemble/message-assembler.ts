import { assertNever } from "../assert-never.js";
import type {
  Block,
  DataTableBlock,
  RichTextBlock,
  RichTextElement,
  TableBlock,
  TableCell,
} from "../blocks/types.js";
import { StandardBudgetLedger } from "../budget/standard-budget-ledger.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { CONTEXT_ELEMENTS_MAX, MAX_BLOCKS_PER_MESSAGE } from "../constants.js";
import type { BudgetClaim, ConversionMessage, OverflowMode, PlainTextRenderer } from "../types.js";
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
    let ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);

    const flush = (): void => {
      if (current.length === 0) {
        return;
      }
      messages.push({
        blocks: current,
        text: this.plainText.renderFromBlocks(current),
      });
      current = [];
      ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
    };

    for (const block of blocks) {
      const claim = claimForBlock(block);
      if (!ledger.tryReserveClaim(claim)) {
        flush();
        if (!ledger.tryReserveClaim(claim)) {
          // Single block exceeds an empty message budget — emit alone and continue.
          ctx.degradations.add({
            nodeType: "message",
            from: block.type,
            to: "own-message",
            reason: "Block exceeds per-message budget; placed in its own message",
            path: ctx.path,
          });
          messages.push({
            blocks: [block],
            text: this.plainText.renderFromBlocks([block]),
          });
          ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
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
  const elements: ContextBlockElements = [];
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
    case "rich_text":
    case "header":
    case "divider":
    case "section":
    case "image":
    case "context":
    case "container":
      return { blocks: 1 };
    default:
      return assertNever(block);
  }
}

function countEmittedTableChars(block: TableBlock | DataTableBlock): number {
  let total = 0;
  for (const row of block.rows) {
    for (const cell of row) {
      total += cellTextLength(cell);
    }
  }
  return total;
}

function cellTextLength(cell: TableCell): number {
  if (cell.type === "raw_text" || cell.type === "raw_number") {
    return cell.text.length;
  }
  // rich_text cell — approximate via JSON length of text nodes
  return JSON.stringify(cell).length;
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
