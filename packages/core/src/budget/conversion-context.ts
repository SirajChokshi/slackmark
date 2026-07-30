import type { Definition, FootnoteDefinition, RootContent } from "mdast";

import type { MarkdownBlock } from "../blocks/types.js";
import type { CapabilityFlags } from "../capabilities/capabilities.js";
import type {
  BudgetLedger,
  ConversionStrategy,
  DegradationCollector,
  ImageRenderer,
  MentionResolvers,
  OperationContext,
  OverflowMode,
  ReceiptCollector,
  SlackUploader,
} from "../types.js";

/**
 * Immutable resolved config for one conversion.
 */
export interface ResolvedConfig {
  readonly capabilities: CapabilityFlags;
  readonly overflow: OverflowMode;
  readonly strategy: ConversionStrategy;
  readonly renderers: ReadonlyArray<ImageRenderer>;
  readonly uploader: SlackUploader | undefined;
  readonly enableMath: boolean;
  readonly enableInlineMath: boolean;
  readonly enableFrontmatter: boolean;
  readonly mentionResolvers: MentionResolvers | undefined;
  readonly operation: OperationContext;
}

export interface ConversionContextDeps {
  readonly config: ResolvedConfig;
  readonly budget: BudgetLedger;
  readonly degradations: DegradationCollector;
  readonly receipts: ReceiptCollector;
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly footnotes: ReadonlyMap<string, FootnoteDefinition>;
  readonly footnoteOrder: ReadonlyArray<string>;
  readonly footnoteNumbers?: ReadonlyMap<string, number>;
  readonly precedingHeading: string | undefined;
  readonly path: string;
  readonly markdownSourceNodes?: Map<MarkdownBlock, RootContent>;
}

/**
 * Per-call conversion state. Never stored on converter instances.
 */
export class ConversionContext {
  readonly config: ResolvedConfig;
  readonly budget: BudgetLedger;
  readonly degradations: DegradationCollector;
  readonly receipts: ReceiptCollector;
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly footnotes: ReadonlyMap<string, FootnoteDefinition>;
  readonly footnoteOrder: ReadonlyArray<string>;
  readonly footnoteNumbers: ReadonlyMap<string, number>;
  readonly precedingHeading: string | undefined;
  readonly path: string;
  private readonly mutableMarkdownSourceNodes: Map<MarkdownBlock, RootContent>;
  readonly markdownSourceNodes: ReadonlyMap<MarkdownBlock, RootContent>;

  constructor(deps: ConversionContextDeps) {
    this.config = deps.config;
    this.budget = deps.budget;
    this.degradations = deps.degradations;
    this.receipts = deps.receipts;
    this.definitions = deps.definitions;
    this.footnotes = deps.footnotes;
    this.footnoteOrder = deps.footnoteOrder;
    this.footnoteNumbers =
      deps.footnoteNumbers ??
      new Map(deps.footnoteOrder.map((identifier, index) => [identifier, index + 1]));
    this.precedingHeading = deps.precedingHeading;
    this.path = deps.path;
    this.mutableMarkdownSourceNodes =
      deps.markdownSourceNodes ?? new Map<MarkdownBlock, RootContent>();
    this.markdownSourceNodes = this.mutableMarkdownSourceNodes;
  }

  /**
   * Create an associated Markdown projection and register its provenance in one
   * operation. Callers never need to coordinate block identity with a side map.
   */
  createMarkdownBlock(text: string, source: RootContent): MarkdownBlock {
    const block: MarkdownBlock = { type: "markdown", text };
    this.mutableMarkdownSourceNodes.set(block, source);
    return block;
  }

  withDegradations(degradations: DegradationCollector): ConversionContext {
    return new ConversionContext({
      config: this.config,
      budget: this.budget,
      degradations,
      receipts: this.receipts,
      definitions: this.definitions,
      footnotes: this.footnotes,
      footnoteOrder: this.footnoteOrder,
      footnoteNumbers: this.footnoteNumbers,
      precedingHeading: this.precedingHeading,
      path: this.path,
      markdownSourceNodes: this.mutableMarkdownSourceNodes,
    });
  }
}
