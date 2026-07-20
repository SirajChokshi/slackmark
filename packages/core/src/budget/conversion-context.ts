import type { Definition, FootnoteDefinition } from "mdast";

import type { CapabilityFlags } from "../capabilities/capabilities.js";
import type {
  BudgetLedger,
  ConversionStrategy,
  DegradationCollector,
  ImageRenderer,
  MentionResolvers,
  OverflowMode,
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
  readonly enableFrontmatter: boolean;
  readonly mentionResolvers: MentionResolvers | undefined;
}

export interface ConversionContextDeps {
  readonly config: ResolvedConfig;
  readonly budget: BudgetLedger;
  readonly degradations: DegradationCollector;
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly footnotes: ReadonlyMap<string, FootnoteDefinition>;
  readonly footnoteOrder: ReadonlyArray<string>;
  readonly precedingHeading: string | undefined;
  readonly path: string;
}

/**
 * Per-call conversion state. Never stored on converter instances.
 */
export class ConversionContext {
  readonly config: ResolvedConfig;
  readonly budget: BudgetLedger;
  readonly degradations: DegradationCollector;
  readonly definitions: ReadonlyMap<string, Definition>;
  readonly footnotes: ReadonlyMap<string, FootnoteDefinition>;
  readonly footnoteOrder: ReadonlyArray<string>;
  readonly precedingHeading: string | undefined;
  readonly path: string;

  constructor(deps: ConversionContextDeps) {
    this.config = deps.config;
    this.budget = deps.budget;
    this.degradations = deps.degradations;
    this.definitions = deps.definitions;
    this.footnotes = deps.footnotes;
    this.footnoteOrder = deps.footnoteOrder;
    this.precedingHeading = deps.precedingHeading;
    this.path = deps.path;
  }

  withPath(segment: string): ConversionContext {
    return new ConversionContext({
      config: this.config,
      budget: this.budget,
      degradations: this.degradations,
      definitions: this.definitions,
      footnotes: this.footnotes,
      footnoteOrder: this.footnoteOrder,
      precedingHeading: this.precedingHeading,
      path: this.path.length === 0 ? segment : `${this.path}/${segment}`,
    });
  }

  withPrecedingHeading(heading: string | undefined): ConversionContext {
    return new ConversionContext({
      config: this.config,
      budget: this.budget,
      degradations: this.degradations,
      definitions: this.definitions,
      footnotes: this.footnotes,
      footnoteOrder: this.footnoteOrder,
      precedingHeading: heading,
      path: this.path,
    });
  }

  withDegradations(degradations: DegradationCollector): ConversionContext {
    return new ConversionContext({
      config: this.config,
      budget: this.budget,
      degradations,
      definitions: this.definitions,
      footnotes: this.footnotes,
      footnoteOrder: this.footnoteOrder,
      precedingHeading: this.precedingHeading,
      path: this.path,
    });
  }
}
