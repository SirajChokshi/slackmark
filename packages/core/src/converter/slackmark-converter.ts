import type { Definition, FootnoteDefinition, Heading, Root, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";

import { collectFlattenedUrls, type FlattenedUrl } from "../adapters/block-to-plain-text.js";
import type { Block } from "../blocks/types.js";
import { ConversionContext, type ResolvedConfig } from "../budget/conversion-context.js";
import { RecordingDegradationCollector } from "../budget/recording-degradation-collector.js";
import { RecordingReceiptCollector } from "../budget/recording-receipt-collector.js";
import { StandardBudgetLedger } from "../budget/standard-budget-ledger.js";
import { createOperationScope, throwIfOperationEnded } from "../budget/operation-scope.js";
import {
  buildFootnoteBlocks,
  coalescedBlockCount,
  type MessageAssembler,
} from "../assemble/message-assembler.js";
import type { AdapterRegistry } from "../registry/adapter-registry.js";
import {
  MAX_BLOCKS_PER_MESSAGE,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
} from "../constants.js";
import {
  ConfigurationError,
  attachReceipts,
  cloneConfigurationError,
  cloneOperationError,
  isConfigurationError,
  isOperationError,
  isOperationErrorCarrier,
  lockReceiptSnapshot,
} from "../errors.js";
import { sliceSurrogateSafe, surrogateSafeEnd } from "../utf16.js";
import type {
  ConversionMessagesResult,
  ConversionResult,
  ConvertOptions,
  DegradationCollector,
  MarkdownParser,
  OperationContext,
  PlainTextRenderer,
  ReceiptCollector,
} from "../types.js";
import { ConversionStrategy, OverflowMode } from "../types.js";

import { findGfmTableComplexityRisk } from "./gfm-table-complexity.js";
import { readOperationOptions, resolveConfig } from "./resolve-config.js";

export interface SlackMarkConverterDeps {
  readonly parser: MarkdownParser;
  readonly registry: AdapterRegistry;
  readonly assembler: MessageAssembler;
  readonly plainText: PlainTextRenderer;
  readonly defaultOptions: ConvertOptions;
}

/**
 * Primary public API class — stateless across concurrent convert() calls.
 */
export class SlackMarkConverter {
  private readonly parser: MarkdownParser;
  private readonly registry: AdapterRegistry;
  private readonly assembler: MessageAssembler;
  private readonly plainText: PlainTextRenderer;
  private readonly defaultOptions: ConvertOptions;

  constructor(deps: SlackMarkConverterDeps) {
    this.parser = deps.parser;
    this.registry = deps.registry;
    this.assembler = deps.assembler;
    this.plainText = deps.plainText;
    this.defaultOptions = deps.defaultOptions;
  }

  /**
   * Convert markdown to a single message. Always uses overflow=degrade so content
   * is truncated with degradations rather than silently dropping split messages.
   * Callers that need multi-message output should use {@link convertToMessages}.
   */
  async convert(markdown: string, options?: ConvertOptions): Promise<ConversionResult> {
    readOperationOptions(options);
    resolveConfig(this.defaultOptions, options, {
      signal: undefined,
      deadlineMs: undefined,
    });
    let singleOptions: ConvertOptions;
    try {
      singleOptions = { ...options, overflow: OverflowMode.Degrade };
    } catch (cause) {
      throw new ConfigurationError("Conversion options could not be read", {
        code: "invalid_options",
        stage: "configuration",
        cause,
      });
    }
    const multi = await this.convertToMessages(markdown, singleOptions);
    const first = multi.messages[0] ?? { blocks: [], text: " " };
    return {
      blocks: first.blocks,
      text: first.text,
      degradations: multi.degradations,
      receipts: multi.receipts,
    };
  }

  /**
   * Advanced execution seam for orchestrators that already own an absolute
   * operation context. The returned promise tracks underlying conversion work.
   */
  async convertWithContext(
    markdown: string,
    options: ConvertOptions | undefined,
    operation: OperationContext,
    receipts: ReceiptCollector = new RecordingReceiptCollector(),
  ): Promise<ConversionResult> {
    // Overriding `overflow` below hides an invalid caller value from `resolveConfig`,
    // so validate the caller's options first — as `convert()` does.
    resolveConfig(this.defaultOptions, options, operation);
    const multi = await this.convertToMessagesWithContext(
      markdown,
      { ...options, overflow: OverflowMode.Degrade },
      operation,
      receipts,
    );
    const first = multi.messages[0] ?? { blocks: [], text: " " };
    return {
      blocks: first.blocks,
      text: first.text,
      degradations: multi.degradations,
      receipts: multi.receipts,
    };
  }

  /**
   * Convert markdown into one or more messages at semantic boundaries.
   */
  async convertToMessages(
    markdown: string,
    options?: ConvertOptions,
  ): Promise<ConversionMessagesResult> {
    const receipts = new RecordingReceiptCollector();
    const operation = createOperationScope(readOperationOptions(options), "conversion");
    const underlying = this.convertUnderOperation(markdown, options, operation.context, receipts);
    settleReceiptsWith(underlying, receipts);
    try {
      return await operation.race(underlying);
    } catch (error) {
      throw lockReceiptSnapshot(attachReceipts(error, receipts.all(), receipts.settled()));
    } finally {
      operation.cleanup();
    }
  }

  /**
   * Advanced multi-message seam paired with {@link convertWithContext}.
   */
  async convertToMessagesWithContext(
    markdown: string,
    options: ConvertOptions | undefined,
    operation: OperationContext,
    receipts: ReceiptCollector = new RecordingReceiptCollector(),
  ): Promise<ConversionMessagesResult> {
    try {
      return await this.convertUnderOperation(markdown, options, operation, receipts);
    } catch (error) {
      throw attachReceipts(error, receipts.all(), receipts.settled());
    } finally {
      receipts.settle();
    }
  }

  private async convertUnderOperation(
    markdown: string,
    options: ConvertOptions | undefined,
    operation: OperationContext,
    receipts: ReceiptCollector,
  ): Promise<ConversionMessagesResult> {
    throwIfOperationEnded(operation, "conversion");
    const config = resolveConfig(this.defaultOptions, options, operation);
    const degradations = new RecordingDegradationCollector();
    // When splitting, lift the block + chart caps during emission; the assembler
    // re-applies per-message budgets. Table/markdown/total char caps stay on so
    // oversized single blocks cannot be emitted.
    const splitting = config.overflow === OverflowMode.Split;
    const budget = new StandardBudgetLedger(
      splitting ? Number.MAX_SAFE_INTEGER : MAX_BLOCKS_PER_MESSAGE,
      { enforceChartCap: !splitting },
    );

    try {
      if (config.strategy === ConversionStrategy.MarkdownBlock) {
        return this.emitAsMarkdownBlocks(markdown, config, degradations, receipts, budget);
      }

      const tableRisk = findGfmTableComplexityRisk(markdown);
      if (tableRisk !== undefined) {
        const fallback = config.capabilities.markdownBlock ? "markdown" : "section";
        degradations.add({
          nodeType: "table",
          from: `${String(tableRisk.observed)} ${tableRisk.kind}`,
          to: fallback,
          reason: `GFM table exceeds parser safety limit of ${String(tableRisk.limit)} ${tableRisk.kind}; emitted source fallback`,
          path: `line[${String(tableRisk.line)}]`,
          details: {
            code: "gfm_table_parse_budget_exceeded",
            stage: "parse",
            retryable: false,
          },
        });
        return this.emitAsMarkdownBlocks(markdown, config, degradations, receipts, budget);
      }

      const tree = await this.parser.parse(markdown, {
        enableMath: config.enableMath,
        enableInlineMath: config.enableInlineMath,
        enableFrontmatter: config.enableFrontmatter,
      });
      throwIfOperationEnded(operation, "parse");

      const { definitions, footnotes, footnoteOrder } = collectRefs(tree, degradations);
      let precedingHeading: string | undefined;
      const emitted: Block[] = [];

      let index = 0;
      for (const node of tree.children) {
        throwIfOperationEnded(operation, "conversion");
        // Message boundaries are chosen after emission. In split mode, validate
        // each semantic unit against an empty message, then let the assembler
        // enforce cumulative limits for the messages it creates.
        if (splitting) {
          budget.resetForNewMessage();
        }
        const ctx = new ConversionContext({
          config,
          budget,
          degradations,
          receipts,
          definitions,
          footnotes,
          footnoteOrder,
          precedingHeading,
          path: `root[${String(index)}]`,
        });

        if (node.type === "heading") {
          precedingHeading = toString(node as Heading);
        }

        const reservedBefore = budget.snapshot().blocks;
        const blocks = await this.registry.emit(node as RootContent, ctx);
        refundCoalescedBlocks(budget, reservedBefore, emitted.at(-1), blocks);
        emitted.push(...blocks);
        index += 1;
      }

      const footnoteNumbers = new Map<string, number>();
      footnoteOrder.forEach((id, i) => footnoteNumbers.set(id, i + 1));
      const footnoteEntries = footnoteOrder.map((id, i) => {
        const def = footnotes.get(id);
        if (def !== undefined) {
          const dropped: FlattenedUrl[] = [];
          collectFlattenedUrls(def, dropped);
          for (const { nodeType, url } of dropped) {
            degradations.add({
              nodeType,
              from: url,
              to: "label_only",
              reason: "Footnote body renders as plain context text; URL dropped",
              path: `footnote[${String(i + 1)}]`,
            });
          }
        }
        return {
          n: i + 1,
          text: def !== undefined ? footnoteBodyText(def, footnoteNumbers).trim() : id,
        };
      });
      const footnoteBlocks = buildFootnoteBlocks(footnoteEntries, degradations);

      const assembleCtx = new ConversionContext({
        config,
        budget,
        degradations,
        receipts,
        definitions,
        footnotes,
        footnoteOrder,
        precedingHeading,
        path: "assemble",
      });
      const messages = this.assembler.assemble(emitted, assembleCtx, footnoteBlocks);

      return {
        messages,
        degradations: degradations.all(),
        receipts: receipts.all(),
      };
    } catch (err) {
      if (isConfigurationError(err)) {
        throw cloneConfigurationError(err);
      }
      if (isOperationError(err)) {
        throw err === operation.signal?.reason || isOperationErrorCarrier(err)
          ? err
          : cloneOperationError(err, "conversion");
      }
      // User markdown must never throw — degrade to a single section.
      degradations.add({
        nodeType: "document",
        from: "convert",
        to: "section",
        reason: "Conversion failed; emitted plain-text fallback",
        path: "root",
        details: {
          code: "document_conversion_failed",
          stage: "conversion",
          retryable: false,
        },
      });
      const text = safeNotificationText(this.plainText, markdown, degradations);
      return {
        messages: [
          {
            blocks: [
              {
                type: "section",
                text: { type: "mrkdwn", text: clampSectionFallback(text, degradations) },
              },
            ],
            text,
          },
        ],
        degradations: degradations.all(),
        receipts: receipts.all(),
      };
    }
  }

  private emitAsMarkdownBlocks(
    markdown: string,
    config: ResolvedConfig,
    degradations: RecordingDegradationCollector,
    receipts: ReceiptCollector,
    budget: StandardBudgetLedger,
  ): ConversionMessagesResult {
    const chunks = chunkMarkdown(markdown, 12_000);
    let blocks: Block[] = [];
    if (!config.capabilities.markdownBlock) {
      degradations.add({
        nodeType: "document",
        from: "markdown-block",
        to: "section",
        reason: "markdownBlock capability off; emitting section fallback",
        path: "root",
      });
      const text = safeNotificationText(this.plainText, markdown, degradations);
      blocks = [
        {
          type: "section",
          text: { type: "mrkdwn", text: clampSectionFallback(text, degradations) },
        },
      ];
    } else {
      for (const chunk of chunks) {
        if (config.overflow === OverflowMode.Split) {
          budget.resetForNewMessage();
        }
        if (!budget.tryReserveClaim({ blocks: 1, markdownChars: chunk.length })) {
          degradations.add({
            nodeType: "document",
            from: "markdown-block",
            to: "truncated",
            reason: "markdown 12k cumulative budget exhausted",
            path: "root",
          });
          break;
        }
        blocks.push({ type: "markdown", text: chunk });
      }
    }

    const assembleCtx = new ConversionContext({
      config,
      budget,
      degradations,
      receipts,
      definitions: new Map(),
      footnotes: new Map(),
      footnoteOrder: [],
      precedingHeading: undefined,
      path: "assemble",
    });
    // Markdown strategy has no GFM footnote pass; assembler still applies overflow split/degrade.
    const messages = this.assembler.assemble(blocks, assembleCtx, []);
    return {
      messages,
      degradations: degradations.all(),
      receipts: receipts.all(),
    };
  }
}

/**
 * Reconcile a node's block reservation with the blocks it actually contributes.
 *
 * A node reserves its blocks before it emits, which is the only order that can gate an
 * adapter. Once the node has emitted, adjacent rich_text sections are known to merge
 * during assembly, so the reservation is reduced to the merged count. Character and chart
 * totals are untouched: coalescing does not shrink them.
 */
function refundCoalescedBlocks(
  budget: StandardBudgetLedger,
  reservedBefore: number,
  previous: Block | undefined,
  blocks: ReadonlyArray<Block>,
): void {
  const snapshot = budget.snapshot();
  const reserved = snapshot.blocks - reservedBefore;
  const actual = coalescedBlockCount(previous, blocks);
  if (reserved <= actual) {
    return;
  }
  budget.restore({ ...snapshot, blocks: snapshot.blocks - (reserved - actual) });
}

function settleReceiptsWith(promise: Promise<unknown>, receipts: ReceiptCollector): void {
  void promise.then(
    () => {
      receipts.settle();
      return undefined;
    },
    () => {
      receipts.settle();
      return undefined;
    },
  );
}

function safeNotificationText(
  plainText: PlainTextRenderer,
  markdown: string,
  degradations: DegradationCollector,
): string {
  const raw = plainText.render(markdown);
  if (raw.length <= MESSAGE_TEXT_SAFETY_MAX_CHARS) {
    return raw;
  }
  degradations.add({
    nodeType: "message",
    from: `${String(raw.length)} text chars`,
    to: `${String(MESSAGE_TEXT_SAFETY_MAX_CHARS)} text chars`,
    reason: "Notification text truncated to 40k safety limit",
    path: "root",
  });
  return sliceSurrogateSafe(raw, MESSAGE_TEXT_SAFETY_MAX_CHARS);
}

function clampSectionFallback(text: string, degradations: DegradationCollector): string {
  if (text.length <= SECTION_TEXT_MAX_CHARS) {
    return text;
  }
  degradations.add({
    nodeType: "section",
    from: `${String(text.length)} chars`,
    to: `${String(SECTION_TEXT_MAX_CHARS)} chars`,
    reason: "Section text truncated to 3000 chars",
    path: "root",
  });
  return sliceSurrogateSafe(text, SECTION_TEXT_MAX_CHARS);
}

function collectRefs(
  tree: Root,
  degradations: DegradationCollector,
): {
  definitions: Map<string, Definition>;
  footnotes: Map<string, FootnoteDefinition>;
  footnoteOrder: string[];
} {
  const definitions = new Map<string, Definition>();
  const footnotes = new Map<string, FootnoteDefinition>();
  // CommonMark: when identifiers collide, the first definition takes
  // precedence (spec §Link reference definitions); mdast-util-to-hast applies
  // the same rule to footnote definitions. Ignored duplicates are flagged.
  for (const node of tree.children) {
    if (node.type === "definition") {
      const key = node.identifier.toLowerCase();
      if (definitions.has(key)) {
        degradations.add({
          nodeType: "definition",
          from: node.identifier,
          to: "ignored",
          reason: "Duplicate link reference definition; first definition wins",
          path: "root",
        });
      } else {
        definitions.set(key, node);
      }
    }
    if (node.type === "footnoteDefinition") {
      if (footnotes.has(node.identifier)) {
        degradations.add({
          nodeType: "footnoteDefinition",
          from: node.identifier,
          to: "ignored",
          reason: "Duplicate footnote definition; first definition wins",
          path: "root",
        });
      } else {
        footnotes.set(node.identifier, node);
      }
    }
  }
  // Number footnotes by first reference in document order (not definition order).
  const footnoteOrder: string[] = [];
  const seen = new Set<string>();
  walkFootnoteReferences(tree, (id) => {
    if (!seen.has(id)) {
      seen.add(id);
      footnoteOrder.push(id);
    }
  });
  // Footnotes referenced only from other footnote bodies are rendered too
  // (GitHub lists them after body-referenced ones); breadth-first over the
  // bodies of already-ordered footnotes, cycle-safe via `seen`.
  for (let i = 0; i < footnoteOrder.length; i += 1) {
    const def = footnotes.get(footnoteOrder[i] ?? "");
    if (def === undefined) {
      continue;
    }
    for (const child of def.children) {
      walkFootnoteReferences(child, (id) => {
        if (!seen.has(id)) {
          seen.add(id);
          footnoteOrder.push(id);
        }
      });
    }
  }
  return { definitions, footnotes, footnoteOrder };
}

/**
 * Separator inserted between the children of a flattened footnote body node.
 * Without these, sibling paragraphs and table cells run together as
 * "para onepara two" / "ab12".
 */
const FOOTNOTE_CHILD_SEPARATORS: ReadonlyMap<string, string> = new Map([
  ["footnoteDefinition", "\n"],
  ["blockquote", "\n"],
  ["list", "\n"],
  ["listItem", "\n"],
  ["table", "\n"],
  ["tableRow", " | "],
]);

/**
 * Footnote definition body as plain text with nested footnote references
 * rendered as their `[n]` markers (mdast-util-to-string drops them entirely).
 */
function footnoteBodyText(node: unknown, numbers: ReadonlyMap<string, number>): string {
  if (node === null || typeof node !== "object") {
    return "";
  }
  const record = node as {
    readonly type?: string;
    readonly identifier?: string;
    readonly value?: string;
    readonly alt?: string;
    readonly children?: ReadonlyArray<unknown>;
  };
  if (record.type === "footnoteReference" && typeof record.identifier === "string") {
    const n = numbers.get(record.identifier);
    return n !== undefined ? `[${String(n)}]` : `[^${record.identifier}]`;
  }
  if (typeof record.value === "string") {
    return record.value;
  }
  if (typeof record.alt === "string") {
    return record.alt;
  }
  if (record.children !== undefined) {
    const parts: string[] = [];
    for (const child of record.children) {
      parts.push(footnoteBodyText(child, numbers));
    }
    const separator =
      record.type !== undefined ? (FOOTNOTE_CHILD_SEPARATORS.get(record.type) ?? "") : "";
    return parts.join(separator);
  }
  return "";
}

function walkFootnoteReferences(node: unknown, onRef: (id: string) => void): void {
  if (node === null || typeof node !== "object") {
    return;
  }
  const record = node as {
    readonly type?: string;
    readonly identifier?: string;
    readonly children?: ReadonlyArray<unknown>;
  };
  // Definitions are not part of reading-order numbering.
  if (record.type === "footnoteDefinition") {
    return;
  }
  if (record.type === "footnoteReference" && typeof record.identifier === "string") {
    onRef(record.identifier);
    return;
  }
  if (record.children !== undefined) {
    for (const child of record.children) {
      walkFootnoteReferences(child, onRef);
    }
  }
}

function chunkMarkdown(text: string, max: number): string[] {
  if (text.length <= max) {
    return [text.length > 0 ? text : " "];
  }
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    // Chunk boundaries must not split a surrogate pair (max ≥ 2 guarantees progress).
    const end = surrogateSafeEnd(text, i + max);
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}
