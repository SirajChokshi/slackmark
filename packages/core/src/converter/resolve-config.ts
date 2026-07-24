import { resolveCapabilities } from "../capabilities/capabilities.js";
import type { ResolvedConfig } from "../budget/conversion-context.js";
import { ConfigurationError } from "../errors.js";
import {
  ConversionStrategy,
  OverflowMode,
  type ConvertOptions,
  type ImageRenderer,
  type OperationContext,
  type OperationOptions,
  type RenderRequest,
} from "../types.js";

const RENDERER_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/u;
const CONVERT_OPTION_KEYS: ReadonlySet<string> = new Set([
  "capabilities",
  "capabilityOverrides",
  "overflow",
  "strategy",
  "renderers",
  "uploader",
  "enableMath",
  "enableFrontmatter",
  "mentionResolvers",
  "signal",
  "timeoutMs",
]);

export function readOperationOptions(options: ConvertOptions | undefined): OperationOptions {
  if (options === undefined) {
    return {};
  }
  validatePlainOptions(options, CONVERT_OPTION_KEYS, "conversion options");
  try {
    return {
      signal: Reflect.get(options, "signal") as AbortSignal | undefined,
      timeoutMs: Reflect.get(options, "timeoutMs") as number | undefined,
    };
  } catch (cause) {
    throw new ConfigurationError("Operation options could not be read", {
      code: "invalid_operation_options",
      stage: "configuration",
      cause,
    });
  }
}

/**
 * Merge defaults + per-call options into a frozen ResolvedConfig.
 */
export function resolveConfig(
  defaults: ConvertOptions,
  overrides: ConvertOptions | undefined,
  operation: OperationContext,
): ResolvedConfig {
  if (overrides !== undefined) {
    validatePlainOptions(overrides, CONVERT_OPTION_KEYS, "conversion options");
  }
  let merged: ConvertOptions;
  try {
    merged = {
      ...defaults,
      ...overrides,
      capabilityOverrides: {
        ...defaults.capabilityOverrides,
        ...overrides?.capabilityOverrides,
      },
      renderers: overrides?.renderers ?? defaults.renderers,
      uploader: overrides?.uploader ?? defaults.uploader,
      mentionResolvers: overrides?.mentionResolvers ?? defaults.mentionResolvers,
    };
  } catch (cause) {
    throw new ConfigurationError("Conversion options could not be read", {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }

  const capabilities = resolveCapabilities(merged.capabilities, merged.capabilityOverrides);

  const overflow = merged.overflow ?? OverflowMode.Degrade;
  if (overflow !== OverflowMode.Degrade && overflow !== OverflowMode.Split) {
    throw new ConfigurationError(
      `Invalid overflow mode ${JSON.stringify(overflow)}; use "degrade" or "split".`,
    );
  }

  const strategy = merged.strategy ?? ConversionStrategy.RichTextFirst;
  if (
    strategy !== ConversionStrategy.RichTextFirst &&
    strategy !== ConversionStrategy.MarkdownBlock
  ) {
    throw new ConfigurationError(
      `Invalid strategy ${JSON.stringify(strategy)}; use "rich-text-first" or "markdown-block".`,
    );
  }

  let inputRenderers: ReadonlyArray<ImageRenderer>;
  try {
    inputRenderers = Object.freeze([...(merged.renderers ?? [])]);
  } catch (cause) {
    throw new ConfigurationError("renderers must be an iterable renderer array", {
      code: "invalid_renderer",
      stage: "configuration",
      cause,
    });
  }
  const rendererIds = new Set<string>();
  const resolvedRenderers: ImageRenderer[] = [];
  for (const renderer of inputRenderers) {
    let id: unknown;
    let output: unknown;
    let canRender: unknown;
    let render: unknown;
    try {
      id = Reflect.get(renderer as object, "id");
      output = Reflect.get(renderer as object, "output");
      canRender = Reflect.get(renderer as object, "canRender");
      render = Reflect.get(renderer as object, "render");
    } catch (cause) {
      throw new ConfigurationError("Renderer descriptor could not be read", {
        code: "invalid_renderer",
        stage: "configuration",
        cause,
      });
    }
    if (
      typeof id !== "string" ||
      !RENDERER_ID_RE.test(id) ||
      (output !== "url" && output !== "bytes" && output !== "both") ||
      typeof canRender !== "function" ||
      typeof render !== "function"
    ) {
      throw new ConfigurationError("Renderer id is invalid", {
        code: "invalid_renderer",
        stage: "configuration",
      });
    }
    if (rendererIds.has(id)) {
      throw new ConfigurationError(`Duplicate renderer id: ${id}`, {
        code: "duplicate_renderer_id",
        stage: "configuration",
      });
    }
    rendererIds.add(id);
    const canRenderMethod = canRender as ImageRenderer["canRender"];
    const renderMethod = render as ImageRenderer["render"];
    resolvedRenderers.push(
      Object.freeze({
        id,
        output,
        canRender: (request: RenderRequest): boolean => canRenderMethod.call(renderer, request),
        render: (request: RenderRequest, context: OperationContext) =>
          renderMethod.call(renderer, request, context),
      }) as ImageRenderer,
    );
  }
  const renderers: ReadonlyArray<ImageRenderer> = Object.freeze(resolvedRenderers);
  if (merged.uploader !== undefined) {
    try {
      if (
        (typeof merged.uploader !== "object" && typeof merged.uploader !== "function") ||
        merged.uploader === null ||
        typeof Reflect.get(merged.uploader, "upload") !== "function"
      ) {
        throw new TypeError("upload must be a function");
      }
    } catch (cause) {
      throw new ConfigurationError("uploader is invalid", {
        code: "invalid_uploader",
        stage: "configuration",
        cause,
      });
    }
  }

  return Object.freeze({
    capabilities,
    overflow,
    strategy,
    renderers,
    uploader: merged.uploader,
    enableMath: merged.enableMath === true,
    enableFrontmatter: merged.enableFrontmatter === true,
    mentionResolvers: merged.mentionResolvers,
    operation,
  });
}

function validatePlainOptions(
  value: object,
  allowedKeys: ReadonlySet<string>,
  label: string,
): void {
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  try {
    prototype = Object.getPrototypeOf(value);
    keys = Object.keys(value);
  } catch (cause) {
    throw new ConfigurationError(`${label} could not be inspected`, {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ConfigurationError(`${label} must be a plain object`, {
      code: "invalid_options",
      stage: "configuration",
    });
  }
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      throw new ConfigurationError(`Unknown ${label} key: ${key}`, {
        code: "invalid_options",
        stage: "configuration",
      });
    }
  }
}
