/**
 * slackmark — SlackMark Markdown → Slack Block Kit.
 */

export type { NodeAdapter, Candidate } from "./adapters/node-adapter.js";
export type { Block } from "./blocks/types.js";
export type {
  RichTextBlock,
  HeaderBlock,
  DividerBlock,
  SectionBlock,
  ImageBlock,
  ContextBlock,
  MarkdownBlock,
  TableBlock,
  DataTableBlock,
  DataVisualizationBlock,
  ContainerBlock,
  TableCell,
  RichTextInline,
  RichTextElement,
} from "./blocks/types.js";

export {
  CAPABILITY_PRESETS,
  CapabilityPresetName,
  resolveCapabilities,
} from "./capabilities/capabilities.js";
export type {
  CapabilityFlags,
  CapabilityFlag,
  CapabilityFlagsPartial,
} from "./capabilities/capabilities.js";

export { StandardBudgetLedger } from "./budget/standard-budget-ledger.js";
export type { StandardBudgetLedgerOptions } from "./budget/standard-budget-ledger.js";
export { RecordingDegradationCollector } from "./budget/recording-degradation-collector.js";
export { RecordingReceiptCollector } from "./budget/recording-receipt-collector.js";
export { ConversionContext } from "./budget/conversion-context.js";
export type { ConversionContextDeps, ResolvedConfig } from "./budget/conversion-context.js";

export { AdapterRegistry } from "./registry/adapter-registry.js";
export { MessageAssembler } from "./assemble/message-assembler.js";
export type { MessageAssemblerDeps } from "./assemble/message-assembler.js";
export { DeterministicPlainTextRenderer } from "./assemble/text-fallback.js";
export { RemarkMarkdownParser } from "./parsers/remark-markdown-parser.js";
export { MermaidPieParser } from "./mermaid/mermaid-pie-parser.js";
export { MermaidXyChartParser } from "./mermaid/mermaid-xychart-parser.js";

export { SlackMarkConverter } from "./converter/slackmark-converter.js";
export type { SlackMarkConverterDeps } from "./converter/slackmark-converter.js";
export { createConverter, convert, convertToMessages } from "./converter/create-converter.js";
export type { CreateConverterOptions } from "./converter/create-converter.js";

export {
  ConfigurationError,
  GfmTableParseComplexityError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationError,
  OperationErrorCode,
  OperationShutdownError,
  attachReceipts,
  cloneConfigurationError,
  cloneOperationError,
  isConfigurationError,
  isGfmTableParseComplexityError,
  isOperationError,
  isOperationErrorCarrier,
  lockReceiptSnapshot,
} from "./errors.js";
export type {
  ConfigurationErrorOptions,
  GfmTableComplexityKind,
  OperationErrorOptions,
} from "./errors.js";
export { RetrySafety, UploadPhase, UploadProcessing } from "./receipts.js";
export { ImageRendererOutput } from "./types.js";
export { validateBlocks } from "./validate/validate-blocks.js";
export type { ValidatedBlocks, ValidationIssue } from "./validate/validate-blocks.js";

export type {
  ConversionResult,
  ConversionMessage,
  ConversionMessagesResult,
  ConvertOptions,
  Degradation,
  DegradationDetails,
  DegradationCollector,
  ReceiptCollector,
  BudgetClaim,
  BudgetLedger,
  BudgetSnapshot,
  ImageRenderer,
  UrlImageRenderer,
  BytesImageRenderer,
  BothImageRenderer,
  RendererImage,
  SlackUploader,
  OperationOptions,
  OperationContext,
  UploadReceipt,
  RenderRequest,
  RenderedImage,
  StructuredRendererError,
  BytesImage,
  UrlImage,
  PlainTextRenderer,
  MarkdownParser,
  ParserOptions,
  MermaidChartParser,
  MermaidParseResult,
  MermaidPieAst,
  MermaidXyChartAst,
  MentionResolvers,
  OverflowMode,
  ConversionStrategy,
} from "./types.js";
