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
export type { CapabilityFlags, CapabilityFlagsPartial } from "./capabilities/capabilities.js";

export { StandardBudgetLedger } from "./budget/standard-budget-ledger.js";
export type { StandardBudgetLedgerOptions } from "./budget/standard-budget-ledger.js";
export { RecordingReceiptCollector } from "./budget/recording-receipt-collector.js";
export { ConversionContext } from "./budget/conversion-context.js";
export type { ConversionContextDeps } from "./budget/conversion-context.js";

export { MessageAssembler } from "./assemble/message-assembler.js";
export type { MessageAssemblerDeps } from "./assemble/message-assembler.js";
export { DeterministicPlainTextRenderer } from "./assemble/text-fallback.js";
export { RemarkMarkdownParser } from "./parsers/remark-markdown-parser.js";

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
  cloneOperationError,
  isConfigurationError,
  isGfmTableParseComplexityError,
  isOperationError,
  lockReceiptSnapshot,
} from "./errors.js";
export type { ConfigurationErrorOptions, OperationErrorOptions } from "./errors.js";
export { RetrySafety, UploadPhase, UploadProcessing } from "./receipts.js";
export { ImageRendererOutput } from "./types.js";
export { validateBlocks } from "./validate/validate-blocks.js";
export type { ValidatedBlocks } from "./validate/validate-blocks.js";

export type {
  ConversionResult,
  ConversionMessage,
  ConversionMessagesResult,
  ConvertOptions,
  Degradation,
  DegradationDetails,
  ReceiptCollector,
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
  MentionResolvers,
} from "./types.js";
