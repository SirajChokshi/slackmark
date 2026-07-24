import { BlockquoteAdapter } from "../adapters/blockquote-adapter.js";
import { CodeFenceAdapter } from "../adapters/code-fence-adapter.js";
import { HeadingAdapter } from "../adapters/heading-adapter.js";
import { HtmlBlockAdapter } from "../adapters/html-block-adapter.js";
import { ListAdapter } from "../adapters/list-adapter.js";
import { MathBlockAdapter } from "../adapters/math-block-adapter.js";
import { MermaidFenceAdapter } from "../adapters/mermaid-fence-adapter.js";
import type { NodeAdapter } from "../adapters/node-adapter.js";
import { ParagraphAdapter } from "../adapters/paragraph-adapter.js";
import { SkipAdapter } from "../adapters/skip-adapter.js";
import { TableAdapter } from "../adapters/table-adapter.js";
import { TaskListAdapter } from "../adapters/task-list-adapter.js";
import { ThematicBreakAdapter } from "../adapters/thematic-break-adapter.js";
import { MessageAssembler } from "../assemble/message-assembler.js";
import { DeterministicPlainTextRenderer } from "../assemble/text-fallback.js";
import { MermaidPieParser } from "../mermaid/mermaid-pie-parser.js";
import { MermaidXyChartParser } from "../mermaid/mermaid-xychart-parser.js";
import { RemarkMarkdownParser } from "../parsers/remark-markdown-parser.js";
import { AdapterRegistry } from "../registry/adapter-registry.js";
import type {
  ConversionMessagesResult,
  ConversionResult,
  ConvertOptions,
  MarkdownParser,
  PlainTextRenderer,
} from "../types.js";
import { OverflowMode } from "../types.js";

import { SlackMarkConverter } from "./slackmark-converter.js";

/**
 * Options for the composition root. Extends per-call {@link ConvertOptions}
 * with injectable collaborators and user adapters (prepended).
 */
export interface CreateConverterOptions extends ConvertOptions {
  readonly adapters?: ReadonlyArray<NodeAdapter>;
  readonly parser?: MarkdownParser;
  readonly plainText?: PlainTextRenderer;
}

/**
 * Single composition root — wires default implementations.
 */
export function createConverter(options: CreateConverterOptions = {}): SlackMarkConverter {
  const parser = options.parser ?? new RemarkMarkdownParser();
  const plainText = options.plainText ?? new DeterministicPlainTextRenderer();
  const pieParser = new MermaidPieParser();
  const xyParser = new MermaidXyChartParser();

  const builtIns: NodeAdapter[] = [
    new MermaidFenceAdapter({ pieParser, xyParser }),
    new MathBlockAdapter(),
    new TaskListAdapter(),
    new ListAdapter(),
    new TableAdapter(),
    new HeadingAdapter(),
    new ParagraphAdapter(),
    new BlockquoteAdapter(),
    new CodeFenceAdapter(),
    new ThematicBreakAdapter(),
    new HtmlBlockAdapter(),
    new SkipAdapter(),
  ];

  const registry = new AdapterRegistry([...(options.adapters ?? []), ...builtIns]);
  const assembler = new MessageAssembler({ plainText });

  const defaultOptions: ConvertOptions = {
    capabilities: options.capabilities,
    capabilityOverrides: options.capabilityOverrides,
    overflow: options.overflow ?? OverflowMode.Degrade,
    strategy: options.strategy,
    renderers: Object.freeze([...(options.renderers ?? [])]),
    uploader: options.uploader,
    enableMath: options.enableMath,
    enableFrontmatter: options.enableFrontmatter,
    mentionResolvers: options.mentionResolvers,
    control: options.control,
  };

  return new SlackMarkConverter({
    parser,
    registry,
    assembler,
    plainText,
    defaultOptions,
  });
}

/**
 * Convenience API — creates a default converter per call.
 */
export function convert(markdown: string, options?: ConvertOptions): Promise<ConversionResult> {
  return createConverter(options).convert(markdown, options);
}

/**
 * Convenience multi-message API.
 */
export function convertToMessages(
  markdown: string,
  options?: ConvertOptions,
): Promise<ConversionMessagesResult> {
  return createConverter(options).convertToMessages(markdown, options);
}
