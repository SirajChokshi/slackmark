import type { Root } from "mdast";

import type { Block } from "./blocks/types.js";
import type { CapabilityFlags, CapabilityPresetName } from "./capabilities/capabilities.js";

/**
 * Structured degradation emitted when content falls back or is truncated.
 */
export interface Degradation {
  readonly nodeType: string;
  readonly from: string;
  readonly to: string;
  readonly reason: string;
  readonly path: string;
}

/**
 * Total conversion result — never throws on user markdown.
 */
export interface ConversionResult {
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
  readonly degradations: ReadonlyArray<Degradation>;
}

/**
 * One message chunk from multi-message conversion.
 */
export interface ConversionMessage {
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
}

/**
 * Multi-message conversion result.
 */
export interface ConversionMessagesResult {
  readonly messages: ReadonlyArray<ConversionMessage>;
  readonly degradations: ReadonlyArray<Degradation>;
}

export const OverflowMode = {
  Degrade: "degrade",
  Split: "split",
} as const;

export type OverflowMode = (typeof OverflowMode)[keyof typeof OverflowMode];

export const ConversionStrategy = {
  RichTextFirst: "rich-text-first",
  MarkdownBlock: "markdown-block",
} as const;

export type ConversionStrategy = (typeof ConversionStrategy)[keyof typeof ConversionStrategy];

/**
 * Request passed to {@link ImageRenderer}.
 */
export interface RenderRequest {
  readonly lang: string;
  readonly source: string;
  readonly altText: string;
}

export type BytesImage = {
  readonly kind: "bytes";
  readonly data: Uint8Array;
  readonly mimeType: "image/png" | "image/jpeg" | "image/gif";
  readonly filename: string;
};

export type UrlImage = {
  readonly kind: "url";
  readonly imageUrl: string;
};

export type RenderedImage = UrlImage | BytesImage;

/**
 * Pluggable image renderer for mermaid/math/diagram fences (phase-2 adapters).
 */
export interface ImageRenderer {
  canRender(req: RenderRequest): boolean;
  render(req: RenderRequest): Promise<(RenderedImage & { readonly altText: string }) | null>;
}

/**
 * Uploads bytes-producing renderer output to Slack files API.
 */
export interface SlackUploader {
  upload(img: BytesImage): Promise<{ readonly fileId: string }>;
}

/**
 * Optional mention resolvers (off by default).
 */
export interface MentionResolvers {
  readonly resolveUser?: (handle: string) => string | undefined;
  readonly resolveChannel?: (name: string) => string | undefined;
}

/**
 * Public conversion options (per-call).
 * Custom adapters are wired via {@link createConverter}, not per-call options.
 */
export interface ConvertOptions {
  readonly capabilities?:
    | CapabilityPresetName
    | CapabilityFlags
    | CapabilityFlagsPartial
    | undefined;
  readonly capabilityOverrides?: CapabilityFlagsPartial | undefined;
  readonly overflow?: OverflowMode | undefined;
  readonly strategy?: ConversionStrategy | undefined;
  readonly renderers?: ReadonlyArray<ImageRenderer> | undefined;
  readonly uploader?: SlackUploader | undefined;
  readonly enableMath?: boolean | undefined;
  readonly enableFrontmatter?: boolean | undefined;
  readonly mentionResolvers?: MentionResolvers | undefined;
}

export type CapabilityFlagsPartial = {
  readonly [K in keyof CapabilityFlags]?: boolean;
};

/**
 * Collects degradations during a single conversion.
 */
export interface DegradationCollector {
  add(d: Degradation): void;
  all(): ReadonlyArray<Degradation>;
}

/**
 * Budget reservation claimed while planning a candidate.
 */
export interface BudgetClaim {
  readonly blocks?: number;
  readonly tableChars?: number;
  readonly dataTableChars?: number;
  readonly markdownChars?: number;
  readonly chart?: boolean;
  readonly totalChars?: number;
}

/**
 * Message-wide budget ledger.
 */
export interface BudgetLedger {
  readonly maxBlocks: number;
  tryReserveBlocks(count: number): boolean;
  tryReserveTableChars(chars: number): boolean;
  tryReserveDataTableChars(chars: number): boolean;
  tryReserveMarkdownChars(chars: number): boolean;
  tryReserveChart(): boolean;
  tryReserveTotalChars(chars: number): boolean;
  tryReserveClaim(claim: BudgetClaim | undefined): boolean;
  remainingBlocks(): number;
  snapshot(): BudgetSnapshot;
  /** Restore counters to a prior {@link snapshot} (e.g. after an empty emit). */
  restore(snapshot: BudgetSnapshot): void;
  resetForNewMessage(): void;
}

export interface BudgetSnapshot {
  readonly blocks: number;
  readonly tableChars: number;
  readonly dataTableChars: number;
  readonly markdownChars: number;
  readonly charts: number;
  readonly totalChars: number;
}

/**
 * Deterministic markdown → plain text for notification fallbacks.
 */
export interface PlainTextRenderer {
  render(markdown: string): string;
  renderFromBlocks(blocks: ReadonlyArray<Block>): string;
}

/**
 * Swappable markdown parser (wraps remark by default).
 */
export interface MarkdownParser {
  parse(markdown: string, options: ParserOptions): Promise<Root>;
}

export interface ParserOptions {
  readonly enableMath: boolean;
  readonly enableFrontmatter: boolean;
}

/**
 * Mermaid chart grammar parser (pie / xychart).
 */
export interface MermaidChartParser {
  readonly diagramType: "pie" | "xychart-beta";
  parse(source: string): MermaidParseResult;
}

export type MermaidParseResult =
  | { readonly ok: true; readonly value: MermaidPieAst | MermaidXyChartAst }
  | { readonly ok: false; readonly reason: string };

export interface MermaidPieAst {
  readonly kind: "pie";
  readonly title: string | undefined;
  readonly showData: boolean;
  readonly segments: ReadonlyArray<{ readonly label: string; readonly value: number }>;
}

export interface MermaidXyChartAst {
  readonly kind: "xychart-beta";
  readonly title: string | undefined;
  readonly categories: ReadonlyArray<string>;
  readonly xLabel: string | undefined;
  readonly yLabel: string | undefined;
  readonly yMin: number | undefined;
  readonly yMax: number | undefined;
  readonly bars: ReadonlyArray<ReadonlyArray<number>>;
  readonly lines: ReadonlyArray<ReadonlyArray<number>>;
}
