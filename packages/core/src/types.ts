import type { Root } from "mdast";

import type { Block } from "./blocks/types.js";
import type {
  CapabilityFlags,
  CapabilityFlagsPartial,
  CapabilityPresetName,
} from "./capabilities/capabilities.js";

/**
 * Structured degradation emitted when content falls back or is truncated.
 */
export interface Degradation {
  readonly nodeType: string;
  readonly from: string;
  readonly to: string;
  readonly reason: string;
  readonly path: string;
  readonly details?: DegradationDetails | undefined;
}

/**
 * Optional machine-readable context for a degradation. The core fields above
 * remain stable and sufficient for human-readable fallback reporting.
 */
export interface DegradationDetails {
  readonly code?: string | undefined;
  readonly stage?: string | undefined;
  readonly retryable?: boolean | undefined;
  readonly rendererId?: string | undefined;
}

/**
 * Total conversion result — never throws on user markdown.
 */
export interface ConversionResult {
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
  readonly degradations: ReadonlyArray<Degradation>;
  readonly receipts: ReadonlyArray<UploadReceipt>;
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
  readonly receipts: ReadonlyArray<UploadReceipt>;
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
 * Normalized fenced content passed to {@link ImageRenderer}. Display math uses
 * `lang: "math"`; fenced-code languages are lowercase and trimmed.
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
  readonly altText?: string | undefined;
};

export type UrlImage = {
  readonly kind: "url";
  readonly imageUrl: string;
  readonly altText?: string | undefined;
};

export type RenderedImage = UrlImage | BytesImage;

/**
 * Safe machine-readable renderer failure metadata. Implementations must keep
 * untrusted source and collaborator messages out of these fields.
 */
export interface StructuredRendererError {
  readonly code: string;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId?: string | undefined;
}

/**
 * Pluggable image renderer for Mermaid fences that cannot become native
 * charts, display math, and generic code fences.
 *
 * Renderers are consulted in configuration order. {@link canRender} should be
 * a cheap, synchronous capability check; conversion calls {@link render} only
 * after it returns true. Return `null` to decline a request after inspection.
 * Attempt failures are buffered while conversion tries later renderers. A
 * later success emits no failure degradation; only an all-failed chain records
 * the buffered failures before text fallback. URL output must be an absolute
 * `http:` or `https:` URL within Slack's image URL limit.
 */
export const ImageRendererOutput = {
  Url: "url",
  Bytes: "bytes",
  Both: "both",
} as const;

export type ImageRendererOutput = (typeof ImageRendererOutput)[keyof typeof ImageRendererOutput];

export type RendererImage<TOutput extends ImageRendererOutput> = TOutput extends "url"
  ? UrlImage
  : TOutput extends "bytes"
    ? BytesImage
    : RenderedImage;

export interface ImageRenderer<TOutput extends ImageRendererOutput = ImageRendererOutput> {
  /** Stable machine-readable renderer identity. */
  readonly id: string;
  /** Declared output contract, enforced against every non-null result. */
  readonly output: TOutput;
  /** Whether this renderer accepts the normalized language and request. */
  canRender(req: RenderRequest): boolean;
  /** Produce an image or return `null` to let the next renderer try. */
  render(req: RenderRequest, context: OperationContext): Promise<RendererImage<TOutput> | null>;
}

export type UrlImageRenderer = ImageRenderer<"url">;
export type BytesImageRenderer = ImageRenderer<"bytes">;
export type BothImageRenderer = ImageRenderer<"both">;

/**
 * Ergonomic high-level operation bounds.
 */
export interface OperationOptions {
  readonly signal?: AbortSignal | undefined;
  /** Relative milliseconds from call start. */
  readonly timeoutMs?: number | undefined;
}

/**
 * Absolute context passed only to execution collaborators.
 */
export interface OperationContext {
  readonly signal: AbortSignal | undefined;
  readonly deadlineMs: number | undefined;
}

export const UploadPhase = {
  Requested: "requested",
  Allocated: "allocated",
  Uploaded: "uploaded",
  Completed: "completed",
  Shared: "shared",
  Unknown: "unknown",
} as const;

export type UploadPhase = (typeof UploadPhase)[keyof typeof UploadPhase];

export const UploadProcessing = {
  NotRequested: "not-requested",
  Pending: "pending",
  Verified: "verified",
  Unverified: "unverified",
} as const;

export type UploadProcessing = (typeof UploadProcessing)[keyof typeof UploadProcessing];

export const RetrySafety = {
  Never: "never",
  Safe: "safe",
  MayDuplicate: "may-duplicate",
} as const;

export type RetrySafety = (typeof RetrySafety)[keyof typeof RetrySafety];

export interface UploadReceipt {
  readonly kind: "upload";
  readonly provider: string;
  readonly rendererId?: string | undefined;
  readonly filename?: string | undefined;
  readonly phase: UploadPhase;
  readonly fileId?: string | undefined;
  readonly shared: boolean;
  readonly processing: UploadProcessing;
  readonly status?: number | undefined;
  readonly retryAfterMs?: number | undefined;
  readonly providerCode?: string | undefined;
  readonly retrySafety: RetrySafety;
}

/**
 * Uploads bytes-producing renderer output to Slack files API.
 */
export interface SlackUploader {
  upload(
    img: BytesImage,
    context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }>;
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
  readonly signal?: AbortSignal | undefined;
  readonly timeoutMs?: number | undefined;
}

/**
 * Collects degradations during a single conversion.
 */
export interface DegradationCollector {
  add(d: Degradation): void;
  all(): ReadonlyArray<Degradation>;
}

export interface ReceiptCollector {
  add(receipt: UploadReceipt): void;
  all(): ReadonlyArray<UploadReceipt>;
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
  tryReserveClaim(claim: BudgetClaim | undefined): boolean;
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
  parse(source: string): MermaidParseResult;
}

export type MermaidParseResult =
  | { readonly ok: true; readonly value: MermaidPieAst | MermaidXyChartAst }
  | { readonly ok: false; readonly reason: string };

export interface MermaidPieAst {
  readonly kind: "pie";
  readonly title: string | undefined;
  readonly segments: ReadonlyArray<{ readonly label: string; readonly value: number }>;
}

export interface MermaidXyChartAst {
  readonly kind: "xychart-beta";
  readonly title: string | undefined;
  readonly categories: ReadonlyArray<string>;
  readonly xLabel: string | undefined;
  readonly yLabel: string | undefined;
  readonly bars: ReadonlyArray<ReadonlyArray<number>>;
  readonly lines: ReadonlyArray<ReadonlyArray<number>>;
}
