import type { Definition, FootnoteDefinition, Heading, Root, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";

import {
  blockToPlainText,
  collectFlattenedUrls,
  type FlattenedUrl,
} from "../adapters/block-to-plain-text.js";
import { escapeSlackMrkdwnControlText } from "../adapters/phrasing-to-markdown.js";
import { walkSafeAst } from "../adapters/safe-ast.js";
import type { Block, MarkdownBlock } from "../blocks/types.js";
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
  MARKDOWN_CUMULATIVE_MAX_CHARS,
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
  isGfmTableParseComplexityError,
  isOperationError,
  isOperationErrorCarrier,
  lockReceiptSnapshot,
} from "../errors.js";
import { sliceRequiredGraphemeSafe, splitGraphemeSafe } from "../utf16.js";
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
    return firstMessageResult(await this.convertToMessages(markdown, singleOptions));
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
    return firstMessageResult(multi);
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

      let tree: Root;
      try {
        tree = await this.parser.parse(markdown, {
          enableMath: config.enableMath,
          enableInlineMath: config.enableInlineMath,
          enableFrontmatter: config.enableFrontmatter,
        });
      } catch (error) {
        // Parser refusal and operation expiry can happen in the same turn.
        // Never start source-fallback rendering after the operation has ended.
        throwIfOperationEnded(operation, "parse");
        if (!isGfmTableParseComplexityError(error)) {
          throw error;
        }
        const fallback = config.capabilities.markdownBlock ? "markdown" : "section";
        degradations.add({
          nodeType: "table",
          from: `${String(error.observed)} ${error.kind}`,
          to: fallback,
          reason: `GFM table exceeds parser safety limit of ${String(error.limit)} ${error.kind}; emitted source fallback`,
          path: `line[${String(error.line)}]`,
          details: {
            code: error.code,
            stage: error.stage,
            retryable: error.retryable,
          },
        });
        return this.emitAsMarkdownBlocks(markdown, config, degradations, receipts, budget);
      }

      throwIfOperationEnded(operation, "parse");

      const refs = collectRefs(tree, markdown.length, degradations);
      throwIfOperationEnded(operation, "conversion");
      if (!refs.complete) {
        const fallback = config.capabilities.markdownBlock ? "markdown" : "section";
        const malformed = refs.limit === "malformed";
        degradations.add({
          nodeType: "document",
          from: "parsed AST",
          to: fallback,
          reason: malformed
            ? "Semantic discovery could not safely snapshot the parser root; emitted source fallback"
            : `Semantic discovery exceeded its source-derived ${refs.limit ?? "traversal"} budget of ${String(refs.nodeBudget)} nodes; emitted source fallback`,
          path: "root",
          details: {
            code: malformed ? "semantic_ast_malformed" : "semantic_ast_budget_exceeded",
            stage: "discovery",
            retryable: false,
          },
        });
        return this.emitAsMarkdownBlocks(markdown, config, degradations, receipts, budget);
      }
      const { definitions, footnotes, footnoteOrder, footnoteAliases, rootChildren } = refs;
      const footnoteNumbers = new Map<string, number>();
      footnoteOrder.forEach((id, index) => footnoteNumbers.set(id, index + 1));
      for (const [alias, normalized] of footnoteAliases) {
        const number = footnoteNumbers.get(normalized);
        if (number !== undefined) {
          footnoteNumbers.set(alias, number);
        }
      }
      const markdownSourceNodes = new Map<MarkdownBlock, RootContent>();
      let precedingHeading: string | undefined;
      const emitted: Block[] = [];

      let index = 0;
      for (const node of rootChildren) {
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
          footnoteNumbers,
          precedingHeading,
          path: `root[${String(index)}]`,
          markdownSourceNodes,
        });

        if (node.type === "heading") {
          precedingHeading = toString(node as Heading);
        }

        const reservedBefore = budget.snapshot().blocks;
        const blocks = await this.registry.emit(node as RootContent, ctx);
        throwIfOperationEnded(operation, "conversion");
        refundCoalescedBlocks(budget, reservedBefore, emitted.at(-1), blocks);
        emitted.push(...blocks);
        index += 1;
      }

      const renderFootnoteReference = (identifier: string, label: string | undefined): string => {
        const n = footnoteNumbers.get(identifier);
        return n !== undefined ? `[${String(n)}]` : `[^${label ?? identifier}]`;
      };
      const footnoteEntries = footnoteOrder.map((id, i) => {
        const def = footnotes.get(id);
        if (def !== undefined) {
          const dropped: FlattenedUrl[] = [];
          collectFlattenedUrls(def, dropped, definitions);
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
          text: def !== undefined ? blockToPlainText(def, renderFootnoteReference).trim() : id,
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
        footnoteNumbers,
        precedingHeading,
        path: "assemble",
        markdownSourceNodes,
      });
      const messages = this.assembler.assemble(emitted, assembleCtx, footnoteBlocks);
      throwIfOperationEnded(operation, "assembly");

      return {
        messages,
        degradations: degradations.all(),
        receipts: receipts.all(),
      };
    } catch (err) {
      if (isOperationError(err)) {
        throw err === operation.signal?.reason || isOperationErrorCarrier(err)
          ? err
          : cloneOperationError(err, "conversion");
      }
      // Once conversion observes both an operation end and another outcome,
      // operation control flow is authoritative and no source fallback may run.
      throwIfOperationEnded(operation, "conversion");
      if (isConfigurationError(err)) {
        throw cloneConfigurationError(err);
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
      const text = safeNotificationText(this.plainText, markdown, degradations, operation);
      return {
        messages: [
          {
            blocks: [sectionFallbackBlock(text, degradations)],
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
      const text = safeNotificationText(this.plainText, markdown, degradations, config.operation);
      blocks = [sectionFallbackBlock(text, degradations)];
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
    throwIfOperationEnded(config.operation, "assembly");
    return {
      messages,
      degradations: degradations.all(),
      receipts: receipts.all(),
    };
  }
}

function firstMessageResult(result: ConversionMessagesResult): ConversionResult {
  const message = result.messages[0] ?? { blocks: [], text: " " };
  return { ...message, degradations: result.degradations, receipts: result.receipts };
}

function sectionFallbackBlock(text: string, degradations: DegradationCollector): Block {
  const escaped = escapeSlackMrkdwnControlText(text);
  return {
    type: "section",
    text: { type: "mrkdwn", text: clampSectionFallback(escaped, degradations) },
  };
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
  operation: OperationContext,
): string {
  let raw: string;
  try {
    raw = plainText.render(markdown);
  } catch (error) {
    throwIfOperationEnded(operation, "notification");
    throw error;
  }
  throwIfOperationEnded(operation, "notification");
  if (raw.length <= MESSAGE_TEXT_SAFETY_MAX_CHARS) {
    return raw;
  }
  const text = sliceRequiredGraphemeSafe(raw, MESSAGE_TEXT_SAFETY_MAX_CHARS);
  degradations.add({
    nodeType: "message",
    from: `${String(raw.length)} text chars`,
    to: `${String(text.length)} text chars`,
    reason: "Notification text truncated to 40k safety limit",
    path: "root",
  });
  return text;
}

function clampSectionFallback(text: string, degradations: DegradationCollector): string {
  if (text.length <= SECTION_TEXT_MAX_CHARS) {
    return text;
  }
  const truncated = sliceRequiredGraphemeSafe(text, SECTION_TEXT_MAX_CHARS);
  degradations.add({
    nodeType: "section",
    from: `${String(text.length)} chars`,
    to: `${String(truncated.length)} chars`,
    reason: "Section text truncated to 3000-char limit",
    path: "root",
  });
  return truncated;
}

// Canonical mdast consumes source for every leaf and delimiter-bearing container.
// Four nodes per source code unit plus fixed root/container slack is deliberately
// above that structural ratio while still bounding ASTs returned by custom parsers.
const SEMANTIC_AST_BASE_NODES = 64;
const SEMANTIC_AST_NODES_PER_SOURCE_CHAR = 4;
const IDENTIFIER_WHITESPACE_RE = /[\t\n\r ]+/g;

interface CompleteRefs {
  readonly complete: true;
  readonly definitions: Map<string, Definition>;
  readonly footnotes: Map<string, FootnoteDefinition>;
  readonly footnoteOrder: string[];
  readonly footnoteAliases: Map<string, string>;
  readonly rootChildren: ReadonlyArray<RootContent>;
}

interface LimitedRefs {
  readonly complete: false;
  readonly nodeBudget: number;
  readonly limit: "depth" | "malformed" | "nodes" | "work" | undefined;
}

type CollectedRefs = CompleteRefs | LimitedRefs;

function collectRefs(
  tree: Root,
  sourceLength: number,
  degradations: DegradationCollector,
): CollectedRefs {
  const nodeBudget =
    SEMANTIC_AST_BASE_NODES +
    Math.min(sourceLength, MARKDOWN_CUMULATIVE_MAX_CHARS) * SEMANTIC_AST_NODES_PER_SOURCE_CHAR;
  const definitions = new Map<string, Definition>();
  const footnotes = new Map<string, FootnoteDefinition>();
  const referencesByDefinition = new Map<string, ReadonlyArray<string>>();
  const definitionScopes: Array<{
    readonly depth: number;
    readonly references: string[] | undefined;
  }> = [];
  const footnoteAliases = new Map<string, string>();
  const rootChildren: RootContent[] = [];
  let rootChildCount: number | undefined;
  let observedRootChildren = 0;
  let rootStructureReadable = true;
  let knownStructureReadable = true;
  // CommonMark: when identifiers collide, the first definition takes
  // precedence (spec §Link reference definitions); mdast-util-to-hast applies
  // the same rule to footnote definitions. Ignored duplicates are flagged.
  const mainReferences: string[] = [];
  const mainWalk = walkSafeAst(
    tree,
    (item) => {
      if (item.depth === 0) {
        rootChildCount =
          item.type === "root" && item.children === "array" ? item.childCount : undefined;
        rootStructureReadable = rootChildCount !== undefined;
      } else if (item.depth === 1) {
        observedRootChildren += 1;
        if (item.type === undefined || !isObjectNode(item.node)) {
          rootStructureReadable = false;
        } else {
          rootChildren.push(item.node as RootContent);
        }
      }
      if (
        ((item.type === "table" || item.type === "tableRow") &&
          (item.children !== "array" || item.childCount === 0)) ||
        (item.parentType === "table" && item.type !== "tableRow") ||
        (item.parentType === "tableRow" && item.type !== "tableCell")
      ) {
        knownStructureReadable = false;
      }
      while ((definitionScopes.at(-1)?.depth ?? -1) >= item.depth) {
        definitionScopes.pop();
      }
      const identifier = item.identifier;
      if (
        item.depth === 1 &&
        item.parentType === "root" &&
        item.type === "definition" &&
        identifier !== undefined
      ) {
        const key = identifier.toLowerCase();
        if (definitions.has(key)) {
          degradations.add({
            nodeType: "definition",
            from: identifier,
            to: "ignored",
            reason: "Duplicate link reference definition; first definition wins",
            path: "root",
          });
        } else {
          definitions.set(key, item.node as Definition);
        }
      }
      if (item.type === "footnoteDefinition") {
        let references: string[] | undefined;
        if (item.depth === 1 && item.parentType === "root" && identifier !== undefined) {
          const normalized = normalizeFootnoteIdentifier(identifier);
          if (footnotes.has(normalized)) {
            degradations.add({
              nodeType: "footnoteDefinition",
              from: identifier,
              to: "ignored",
              reason: "Duplicate footnote definition; first definition wins",
              path: "root",
            });
          } else {
            footnotes.set(normalized, item.node as FootnoteDefinition);
            references = [];
            referencesByDefinition.set(normalized, references);
          }
        }
        definitionScopes.push({ depth: item.depth, references });
        return "continue";
      }
      if (item.type === "footnoteReference" && identifier !== undefined) {
        const definition = definitionScopes.at(-1);
        if (definition === undefined) {
          recordFootnoteReference(identifier, mainReferences, footnoteAliases);
        } else if (definition.references !== undefined) {
          recordFootnoteReference(identifier, definition.references, footnoteAliases);
        }
        return "skip";
      }
      return "continue";
    },
    { maxDepth: nodeBudget, maxNodes: nodeBudget },
  );
  if (mainWalk.limited) {
    return { complete: false, nodeBudget, limit: mainWalk.limit };
  }
  if (
    !rootStructureReadable ||
    !knownStructureReadable ||
    rootChildCount === undefined ||
    observedRootChildren !== rootChildCount
  ) {
    return { complete: false, nodeBudget, limit: "malformed" };
  }

  // Number footnotes by first reference in document order (not definition order).
  const footnoteOrder: string[] = [];
  const seen = new Set<string>();
  for (const identifier of mainReferences) {
    if (footnotes.has(identifier) && !seen.has(identifier)) {
      seen.add(identifier);
      footnoteOrder.push(identifier);
    }
  }
  // Footnotes referenced only from other footnote bodies are rendered too
  // (GitHub lists them after body-referenced ones); breadth-first over the
  // bodies of already-ordered footnotes, cycle-safe via `seen`.
  for (let index = 0; index < footnoteOrder.length; index += 1) {
    const identifier = footnoteOrder[index];
    if (identifier === undefined) {
      continue;
    }
    for (const referenced of referencesByDefinition.get(identifier) ?? []) {
      if (footnotes.has(referenced) && !seen.has(referenced)) {
        seen.add(referenced);
        footnoteOrder.push(referenced);
      }
    }
  }
  return {
    complete: true,
    definitions,
    footnotes,
    footnoteOrder,
    footnoteAliases,
    rootChildren,
  };
}

function isObjectNode(value: unknown): value is object {
  return (typeof value === "object" && value !== null) || typeof value === "function";
}

function recordFootnoteReference(
  identifier: string,
  into: string[],
  aliases: Map<string, string>,
): void {
  const normalized = normalizeFootnoteIdentifier(identifier);
  aliases.set(identifier, normalized);
  into.push(normalized);
}

function normalizeFootnoteIdentifier(identifier: string): string {
  return identifier.replace(IDENTIFIER_WHITESPACE_RE, " ").trim().toLowerCase();
}

function chunkMarkdown(text: string, max: number): string[] {
  const chunks = splitGraphemeSafe(text, max);
  return chunks.length > 0 ? chunks : [" "];
}
