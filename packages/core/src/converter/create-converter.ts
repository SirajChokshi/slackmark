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
import { ConfigurationError } from "../errors.js";
import type {
  ConversionMessagesResult,
  ConversionResult,
  ConvertOptions,
  MarkdownParser,
  PlainTextRenderer,
} from "../types.js";
import { OverflowMode } from "../types.js";

import { SlackMarkConverter } from "./slackmark-converter.js";

const CREATE_OPTION_KEYS: ReadonlySet<string> = new Set([
  "capabilities",
  "capabilityOverrides",
  "overflow",
  "strategy",
  "renderers",
  "uploader",
  "enableMath",
  "enableFrontmatter",
  "mentionResolvers",
  "adapters",
  "parser",
  "plainText",
]);

/**
 * Options for the composition root. Extends per-call {@link ConvertOptions}
 * with injectable collaborators and user adapters (prepended).
 */
export interface CreateConverterOptions extends Omit<ConvertOptions, "signal" | "timeoutMs"> {
  readonly adapters?: ReadonlyArray<NodeAdapter>;
  readonly parser?: MarkdownParser;
  readonly plainText?: PlainTextRenderer;
}

/**
 * Single composition root — wires default implementations.
 */
export function createConverter(options: CreateConverterOptions = {}): SlackMarkConverter {
  validateCreateOptions(options);
  try {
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
    };

    return new SlackMarkConverter({
      parser,
      registry,
      assembler,
      plainText,
      defaultOptions,
    });
  } catch (cause) {
    if (cause instanceof ConfigurationError) {
      throw cause;
    }
    throw new ConfigurationError("Converter options could not be read", {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }
}

function validateCreateOptions(options: CreateConverterOptions): void {
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  try {
    prototype = Object.getPrototypeOf(options);
    keys = Object.keys(options);
  } catch (cause) {
    throw new ConfigurationError("Converter options could not be inspected", {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ConfigurationError("Converter options must be a plain object", {
      code: "invalid_options",
      stage: "configuration",
    });
  }
  for (const key of keys) {
    if (!CREATE_OPTION_KEYS.has(key)) {
      throw new ConfigurationError(`Unknown converter option: ${key}`, {
        code: "invalid_options",
        stage: "configuration",
      });
    }
  }
}

/**
 * Convenience API — creates a default converter per call.
 */
export function convert(markdown: string, options?: ConvertOptions): Promise<ConversionResult> {
  return createConverter().convert(markdown, options);
}

/**
 * Convenience multi-message API.
 */
export function convertToMessages(
  markdown: string,
  options?: ConvertOptions,
): Promise<ConversionMessagesResult> {
  return createConverter().convertToMessages(markdown, options);
}
