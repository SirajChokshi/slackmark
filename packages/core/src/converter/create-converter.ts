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
import {
  DelegatingBlockNotificationRenderer,
  DeterministicPlainTextRenderer,
  ProjectedBlockNotificationRenderer,
} from "../assemble/text-fallback.js";
import { MermaidPieParser } from "../mermaid/mermaid-pie-parser.js";
import { MermaidXyChartParser } from "../mermaid/mermaid-xychart-parser.js";
import { RemarkMarkdownParser } from "../parsers/remark-markdown-parser.js";
import { AdapterRegistry } from "../registry/adapter-registry.js";
import {
  ConfigurationError,
  isConfigurationError,
  isGfmTableParseComplexityError,
  isOperationError,
} from "../errors.js";
import type {
  ConversionMessagesResult,
  ConversionResult,
  ConvertOptions,
  MarkdownParser,
  ParserOptions,
  PlainTextRenderer,
} from "../types.js";
import { OverflowMode } from "../types.js";

import { SlackMarkConverter } from "./slackmark-converter.js";
import { resolveConfig, resolveRendererDescriptors } from "./resolve-config.js";

const CREATE_OPTION_KEYS: ReadonlySet<string> = new Set([
  "capabilities",
  "capabilityOverrides",
  "overflow",
  "strategy",
  "renderers",
  "uploader",
  "enableMath",
  "enableInlineMath",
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
    const parser =
      options.parser === undefined
        ? new RemarkMarkdownParser()
        : new GuardedMarkdownParser(options.parser);
    const configuredPlainText = options.plainText;
    const plainText =
      configuredPlainText === undefined
        ? new DeterministicPlainTextRenderer()
        : new GuardedPlainTextRenderer(configuredPlainText);
    const notificationText =
      configuredPlainText === undefined
        ? new ProjectedBlockNotificationRenderer()
        : new DelegatingBlockNotificationRenderer(plainText);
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

    const adapters = validateAdapters(options.adapters);
    const registry = new AdapterRegistry([...adapters, ...builtIns]);
    const assembler = new MessageAssembler({ notificationText });

    const configuredDefaults: ConvertOptions = {
      capabilities: options.capabilities,
      capabilityOverrides: options.capabilityOverrides,
      overflow: options.overflow === undefined ? OverflowMode.Degrade : options.overflow,
      strategy: options.strategy,
      renderers: resolveRendererDescriptors(options.renderers),
      uploader: options.uploader,
      enableMath: options.enableMath,
      enableInlineMath: options.enableInlineMath,
      enableFrontmatter: options.enableFrontmatter,
      mentionResolvers: options.mentionResolvers,
    };
    const resolvedDefaults = resolveConfig(configuredDefaults, undefined, {
      signal: undefined,
      deadlineMs: undefined,
    });
    const defaultOptions: ConvertOptions = {
      capabilities: resolvedDefaults.capabilities,
      overflow: resolvedDefaults.overflow,
      strategy: resolvedDefaults.strategy,
      renderers: resolvedDefaults.renderers,
      uploader: resolvedDefaults.uploader,
      enableMath: resolvedDefaults.enableMath,
      enableInlineMath: resolvedDefaults.enableInlineMath,
      enableFrontmatter: resolvedDefaults.enableFrontmatter,
      mentionResolvers: resolvedDefaults.mentionResolvers,
    };

    return new SlackMarkConverter({
      parser,
      registry,
      assembler,
      plainText,
      defaultOptions,
    });
  } catch (cause) {
    if (isConfigurationError(cause)) {
      throw cause;
    }
    throw new ConfigurationError("Converter options could not be read", {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }
}

class GuardedMarkdownParser implements MarkdownParser {
  private readonly parser: MarkdownParser;

  constructor(parser: MarkdownParser) {
    this.parser = parser;
    assertMethod(parser, "parse", "parser");
  }

  async parse(markdown: string, options: ParserOptions): ReturnType<MarkdownParser["parse"]> {
    try {
      return await this.parser.parse(markdown, options);
    } catch (cause) {
      if (
        isConfigurationError(cause) ||
        isGfmTableParseComplexityError(cause) ||
        isOperationError(cause)
      ) {
        throw cause;
      }
      throw new ConfigurationError("Injected parser failed", {
        code: "parser_failed",
        stage: "parse",
        cause,
      });
    }
  }
}

class GuardedPlainTextRenderer implements PlainTextRenderer {
  private readonly renderer: PlainTextRenderer;

  constructor(renderer: PlainTextRenderer) {
    this.renderer = renderer;
    assertMethod(renderer, "render", "plainText");
    assertMethod(renderer, "renderFromBlocks", "plainText");
  }

  render(markdown: string): string {
    try {
      const rendered = this.renderer.render(markdown);
      if (typeof rendered !== "string") {
        throw new TypeError("render must return string");
      }
      return rendered;
    } catch (cause) {
      if (isConfigurationError(cause) || isOperationError(cause)) {
        throw cause;
      }
      throw new ConfigurationError("Injected plain-text renderer failed", {
        code: "plain_text_failed",
        stage: "fallback",
        cause,
      });
    }
  }

  renderFromBlocks(blocks: Parameters<PlainTextRenderer["renderFromBlocks"]>[0]): string {
    try {
      const rendered = this.renderer.renderFromBlocks(blocks);
      if (typeof rendered !== "string") {
        throw new TypeError("renderFromBlocks must return string");
      }
      return rendered;
    } catch (cause) {
      if (isConfigurationError(cause) || isOperationError(cause)) {
        throw cause;
      }
      throw new ConfigurationError("Injected plain-text renderer failed", {
        code: "plain_text_failed",
        stage: "fallback",
        cause,
      });
    }
  }
}

function validateAdapters(
  adapters: ReadonlyArray<NodeAdapter> | undefined,
): ReadonlyArray<NodeAdapter> {
  if (adapters === undefined) {
    return [];
  }
  if (!Array.isArray(adapters)) {
    throw new ConfigurationError("adapters must be an array", {
      code: "invalid_adapter",
      stage: "configuration",
    });
  }
  for (const adapter of adapters) {
    assertMethod(adapter, "match", "adapter");
    assertMethod(adapter, "plan", "adapter");
  }
  return Object.freeze([...adapters]);
}

function assertMethod(collaborator: unknown, method: string, label: string): void {
  try {
    if (
      (typeof collaborator !== "object" && typeof collaborator !== "function") ||
      collaborator === null ||
      typeof Reflect.get(collaborator, method) !== "function"
    ) {
      throw new TypeError(`${method} must be a function`);
    }
  } catch (cause) {
    throw new ConfigurationError(`${label} collaborator is invalid`, {
      code: `invalid_${label}`,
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
