import { assertNever } from "../assert-never.js";
import type {
  Block,
  DataTableBlock,
  RichTextBlock,
  RichTextElement,
  RichTextInline,
  RichTextSection,
  TableBlock,
} from "../blocks/types.js";
import { tableCellCharCount } from "../blocks/table-cell.js";
import { StandardBudgetLedger } from "../budget/standard-budget-ledger.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { throwIfOperationEnded } from "../budget/operation-scope.js";
import {
  CONTAINER_CHILDREN_MAX,
  CONTEXT_ELEMENTS_MAX,
  DATA_TABLE_CELL_CHARS_MAX,
  DATA_TABLE_MAX_DATA_ROWS,
  DATA_VISUALIZATION_MAX_PER_MESSAGE,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
  TABLE_CELL_CHARS_MAX,
  TABLE_MAX_COLS,
} from "../constants.js";
import type {
  BudgetClaim,
  ConversionMessage,
  DegradationCollector,
  PlainTextRenderer,
} from "../types.js";
import { sliceRequiredGraphemeSafe } from "../utf16.js";
import { OverflowMode as Overflow } from "../types.js";

import { omitEmptyRichTextFromBlocks } from "./omit-empty-rich-text.js";
import { renderNotificationText } from "./text-fallback.js";

export function clampNotificationText(
  raw: string,
  degradations: DegradationCollector,
  path: string,
): string {
  const text = sliceRequiredGraphemeSafe(raw, MESSAGE_TEXT_SAFETY_MAX_CHARS);
  if (text === raw) {
    return raw;
  }
  degradations.add({
    nodeType: "message",
    from: `${String(raw.length)} text chars`,
    to: `${String(text.length)} text chars`,
    reason: "Notification text truncated to 40k safety limit",
    path,
  });
  return text;
}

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
    const body = omitEmptyRichTextFromBlocks(blocks, ctx);
    const footnoteBody = omitEmptyRichTextFromBlocks(footnoteBlocks, ctx);
    const coalesced = coalesceRichText(body);

    if (ctx.config.overflow === Overflow.Split) {
      return this.splitMessages(coalesced, footnoteBody, ctx);
    }

    // Degrade: reserve trailing slots for footnotes so they are not sliced off.
    const noteCount = footnoteBody.length;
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

    let notes = footnoteBody;
    if (notes.length > MAX_BLOCKS_PER_MESSAGE) {
      notes = footnoteBody.slice(0, MAX_BLOCKS_PER_MESSAGE);
      ctx.degradations.add({
        nodeType: "footnote",
        from: `${String(footnoteBody.length)} footnote blocks`,
        to: `${String(MAX_BLOCKS_PER_MESSAGE)} footnote blocks`,
        reason: "Footnote blocks alone exceed 50; truncated",
        path: ctx.path,
      });
    }

    const finalBlocks = fitBlocksToMessageBudget([...clippedBody, ...notes], ctx);
    return [this.toMessage(finalBlocks, ctx)];
  }

  private splitMessages(
    bodyBlocks: ReadonlyArray<Block>,
    footnoteBlocks: ReadonlyArray<Block>,
    ctx: ConversionContext,
  ): ReadonlyArray<ConversionMessage> {
    const messages: ConversionMessage[] = [];
    let current: Block[] = [];
    let ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
    const blocks = [...bodyBlocks, ...footnoteBlocks];
    const footnoteReservation = Math.min(footnoteBlocks.length, MAX_BLOCKS_PER_MESSAGE);

    const flush = (): void => {
      if (current.length === 0) {
        return;
      }
      messages.push(this.toMessage(current, ctx));
      current = [];
      ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
    };

    for (const [index, block] of blocks.entries()) {
      // Keep the footnote divider with its first context block. If all notes fit
      // in one message, keep the complete footer together.
      if (
        index === bodyBlocks.length &&
        current.length > 0 &&
        current.length + footnoteReservation > MAX_BLOCKS_PER_MESSAGE
      ) {
        flush();
      }
      const collected = collectBlockClaim(block);
      if (!collected.ok) {
        recordClaimTraversalOmission(block, collected.reason, ctx);
        continue;
      }
      if (!ledger.tryReserveClaim(collected.claim)) {
        flush();
        if (!ledger.tryReserveClaim(collected.claim)) {
          // Single block exceeds an empty message budget (e.g. oversized table) — omit.
          recordBudgetOmission(block, ctx);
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
    return { blocks, text: clampNotificationText(raw, ctx.degradations, ctx.path) };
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

type ClaimTraversalFailureReason = "cycle" | "depth" | "work";

interface CompleteBlockClaim {
  readonly ok: true;
  readonly claim: BudgetClaim;
}

interface IncompleteBlockClaim {
  readonly ok: false;
  readonly reason: ClaimTraversalFailureReason;
}

type BlockClaimCollection = CompleteBlockClaim | IncompleteBlockClaim;

interface ClaimTotals {
  tableChars: number;
  dataTableChars: number;
  markdownChars: number;
  charts: number;
}

interface EnterClaimFrame {
  readonly kind: "enter";
  readonly block: Block;
  readonly depth: number;
}

interface ExitClaimFrame {
  readonly kind: "exit";
  readonly container: Extract<Block, { type: "container" }>;
}

type ClaimFrame = EnterClaimFrame | ExitClaimFrame;

interface CompleteTableCharCount {
  readonly ok: true;
  readonly chars: number;
  readonly visits: number;
}

interface IncompleteTableCharCount {
  readonly ok: false;
}

type TableCharCount = CompleteTableCharCount | IncompleteTableCharCount;

// One outer container plus its documented maximum children, each carrying the
// largest validated table shape. Malformed graphs beyond this work budget are
// omitted instead of making assembly input-size unbounded.
const BLOCK_CLAIM_MAX_VISITS =
  1 + CONTAINER_CHILDREN_MAX * (1 + (DATA_TABLE_MAX_DATA_ROWS + 1) * (TABLE_MAX_COLS + 1));

function fitBlocksToMessageBudget(blocks: ReadonlyArray<Block>, ctx: ConversionContext): Block[] {
  const accepted: Block[] = [];
  const ledger = new StandardBudgetLedger(MAX_BLOCKS_PER_MESSAGE);
  for (const block of blocks) {
    const collected = collectBlockClaim(block);
    if (!collected.ok) {
      recordClaimTraversalOmission(block, collected.reason, ctx);
      continue;
    }
    if (!ledger.tryReserveClaim(collected.claim)) {
      recordBudgetOmission(block, ctx);
      continue;
    }
    accepted.push(block);
  }
  return accepted;
}

/**
 * Collect message-wide limits from one top-level block.
 *
 * Descendants contribute character/chart totals but not block count, matching
 * validation's top-level `blocks.length` semantics. The explicit stack avoids
 * call-stack growth; active-path tracking distinguishes cycles from repeated
 * shared subgraphs, which are counted once per emitted occurrence.
 */
function collectBlockClaim(root: Block): BlockClaimCollection {
  const totals: ClaimTotals = {
    tableChars: 0,
    dataTableChars: 0,
    markdownChars: 0,
    charts: 0,
  };
  const pending: ClaimFrame[] = [{ kind: "enter", block: root, depth: 0 }];
  const activeContainers = new Set<Extract<Block, { type: "container" }>>();
  let visits = 0;

  while (pending.length > 0) {
    const frame = pending.pop();
    if (frame === undefined) {
      break;
    }
    switch (frame.kind) {
      case "exit":
        activeContainers.delete(frame.container);
        continue;
      case "enter":
        break;
      default:
        return assertNever(frame);
    }

    visits += 1;
    if (visits > BLOCK_CLAIM_MAX_VISITS) {
      return { ok: false, reason: "work" };
    }
    if (frame.depth > MAX_BLOCKS_PER_MESSAGE) {
      return { ok: false, reason: "depth" };
    }

    const block = frame.block;
    switch (block.type) {
      case "data_visualization":
        totals.charts += 1;
        if (totals.charts > DATA_VISUALIZATION_MAX_PER_MESSAGE) {
          return completeBlockClaim(totals);
        }
        break;
      case "markdown":
        totals.markdownChars = Math.min(
          MARKDOWN_CUMULATIVE_MAX_CHARS + 1,
          totals.markdownChars + block.text.length,
        );
        if (totals.markdownChars > MARKDOWN_CUMULATIVE_MAX_CHARS) {
          return completeBlockClaim(totals);
        }
        break;
      case "table": {
        const counted = countEmittedTableChars(
          block,
          BLOCK_CLAIM_MAX_VISITS - visits,
          TABLE_CELL_CHARS_MAX - totals.tableChars,
        );
        if (!counted.ok) {
          return { ok: false, reason: "work" };
        }
        visits += counted.visits;
        totals.tableChars = Math.min(TABLE_CELL_CHARS_MAX + 1, totals.tableChars + counted.chars);
        if (totals.tableChars > TABLE_CELL_CHARS_MAX) {
          return completeBlockClaim(totals);
        }
        break;
      }
      case "data_table": {
        const counted = countEmittedTableChars(
          block,
          BLOCK_CLAIM_MAX_VISITS - visits,
          DATA_TABLE_CELL_CHARS_MAX - totals.dataTableChars,
        );
        if (!counted.ok) {
          return { ok: false, reason: "work" };
        }
        visits += counted.visits;
        totals.dataTableChars = Math.min(
          DATA_TABLE_CELL_CHARS_MAX + 1,
          totals.dataTableChars + counted.chars,
        );
        if (totals.dataTableChars > DATA_TABLE_CELL_CHARS_MAX) {
          return completeBlockClaim(totals);
        }
        break;
      }
      case "container": {
        if (activeContainers.has(block)) {
          return { ok: false, reason: "cycle" };
        }
        if (block.child_blocks.length > CONTAINER_CHILDREN_MAX) {
          return { ok: false, reason: "work" };
        }
        activeContainers.add(block);
        pending.push({ kind: "exit", container: block });
        for (let index = block.child_blocks.length - 1; index >= 0; index -= 1) {
          const child = block.child_blocks[index];
          if (child !== undefined) {
            pending.push({ kind: "enter", block: child, depth: frame.depth + 1 });
          }
        }
        break;
      }
      case "rich_text":
      case "header":
      case "divider":
      case "section":
      case "image":
      case "context":
        break;
      default:
        return assertNever(block);
    }
  }

  return completeBlockClaim(totals);
}

function completeBlockClaim(totals: ClaimTotals): CompleteBlockClaim {
  return {
    ok: true,
    claim: {
      blocks: 1,
      tableChars: totals.tableChars,
      dataTableChars: totals.dataTableChars,
      markdownChars: totals.markdownChars,
      charts: totals.charts,
    },
  };
}

function countEmittedTableChars(
  block: TableBlock | DataTableBlock,
  maxVisits: number,
  maxChars: number,
): TableCharCount {
  let chars = 0;
  let visits = 0;
  for (const row of block.rows) {
    visits += 1;
    if (visits > maxVisits) {
      return { ok: false };
    }
    for (const cell of row) {
      visits += 1;
      if (visits > maxVisits) {
        return { ok: false };
      }
      try {
        chars += tableCellCharCount(cell);
      } catch {
        return { ok: false };
      }
      if (chars > maxChars) {
        return { ok: true, chars: maxChars + 1, visits };
      }
    }
  }
  return { ok: true, chars, visits };
}

function recordBudgetOmission(block: Block, ctx: ConversionContext): void {
  ctx.degradations.add({
    nodeType: "message",
    from: block.type,
    to: "omitted",
    reason: "Block exceeds per-message budget; omitted",
    path: ctx.path,
  });
}

function recordClaimTraversalOmission(
  block: Block,
  reason: ClaimTraversalFailureReason,
  ctx: ConversionContext,
): void {
  ctx.degradations.add({
    nodeType: "message",
    from: block.type,
    to: "omitted",
    reason: claimTraversalFailureMessage(reason),
    path: ctx.path,
  });
}

function claimTraversalFailureMessage(reason: ClaimTraversalFailureReason): string {
  switch (reason) {
    case "cycle":
      return "Block budget traversal found a container cycle; omitted";
    case "depth":
      return "Block budget traversal exceeded maximum container depth; omitted";
    case "work":
      return "Block budget traversal exceeded bounded work limit; omitted";
    default:
      return assertNever(reason);
  }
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
        appendCoalescedSectionBreak(pending);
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

/**
 * Slack draws adjacent `rich_text_section` siblings on one line. Coalescing
 * consecutive paragraph blocks would otherwise drop the CommonMark blank-line
 * break; a trailing `\n` on the previous section is the same signal a soft
 * break already uses inside a single section.
 */
const RICH_TEXT_SECTION_BREAK: RichTextInline = { type: "text", text: "\n", style: undefined };

function appendCoalescedSectionBreak(elements: RichTextElement[]): void {
  const lastIndex = elements.length - 1;
  const last = elements[lastIndex];
  if (last === undefined || last.type !== "rich_text_section") {
    return;
  }
  if (sectionEndsWithNewline(last)) {
    return;
  }
  elements[lastIndex] = {
    type: "rich_text_section",
    elements: [...last.elements, RICH_TEXT_SECTION_BREAK],
  };
}

function sectionEndsWithNewline(section: RichTextSection): boolean {
  const lastInline = section.elements[section.elements.length - 1];
  return lastInline?.type === "text" && lastInline.text.endsWith("\n");
}

function isCoalescable(block: RichTextBlock): boolean {
  // Only coalesce pure section flow; leave lists/quotes/preformatted alone as unit
  return block.elements.every((e) => e.type === "rich_text_section");
}
