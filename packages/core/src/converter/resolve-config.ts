import { resolveCapabilities } from "../capabilities/capabilities.js";
import type { ResolvedConfig } from "../budget/conversion-context.js";
import { ConfigurationError } from "../errors.js";
import {
  ConversionStrategy,
  OverflowMode,
  type ConvertOptions,
  type ImageRenderer,
  type MentionResolvers,
  type OperationContext,
  type OperationOptions,
  type RenderRequest,
  type SlackUploader,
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
  "enableInlineMath",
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
  validateOwnedOptionValues(defaults);
  if (overrides !== undefined) {
    validatePlainOptions(overrides, CONVERT_OPTION_KEYS, "conversion options");
  }
  let overrideSnapshot: ConvertOptions | undefined;
  try {
    overrideSnapshot = overrides === undefined ? undefined : { ...overrides };
  } catch (cause) {
    throw new ConfigurationError("Conversion options could not be read", {
      code: "invalid_options",
      stage: "configuration",
      cause,
    });
  }
  validateOwnedOptionValues(overrideSnapshot);
  let merged: ConvertOptions;
  try {
    merged = {
      ...defaults,
      ...overrideSnapshot,
      capabilityOverrides: {
        ...defaults.capabilityOverrides,
        ...overrideSnapshot?.capabilityOverrides,
      },
      renderers:
        overrideSnapshot !== undefined && Object.hasOwn(overrideSnapshot, "renderers")
          ? overrideSnapshot.renderers
          : defaults.renderers,
      uploader:
        overrideSnapshot !== undefined && Object.hasOwn(overrideSnapshot, "uploader")
          ? overrideSnapshot.uploader
          : defaults.uploader,
      mentionResolvers:
        overrideSnapshot !== undefined && Object.hasOwn(overrideSnapshot, "mentionResolvers")
          ? overrideSnapshot.mentionResolvers
          : defaults.mentionResolvers,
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
    throw new ConfigurationError('Invalid overflow mode; use "degrade" or "split".');
  }

  const strategy = merged.strategy ?? ConversionStrategy.RichTextFirst;
  if (
    strategy !== ConversionStrategy.RichTextFirst &&
    strategy !== ConversionStrategy.MarkdownBlock
  ) {
    throw new ConfigurationError('Invalid strategy; use "rich-text-first" or "markdown-block".');
  }

  const renderers = resolveRendererDescriptors(merged.renderers);
  validateUploader(merged.uploader);
  if (merged.enableMath !== undefined && typeof merged.enableMath !== "boolean") {
    throw new ConfigurationError("enableMath must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  if (merged.enableInlineMath !== undefined && typeof merged.enableInlineMath !== "boolean") {
    throw new ConfigurationError("enableInlineMath must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  if (merged.enableFrontmatter !== undefined && typeof merged.enableFrontmatter !== "boolean") {
    throw new ConfigurationError("enableFrontmatter must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  const mentionResolvers = resolveMentionResolvers(merged.mentionResolvers);

  return Object.freeze({
    capabilities,
    overflow,
    strategy,
    renderers,
    uploader: merged.uploader,
    enableMath: merged.enableMath === true,
    enableInlineMath: merged.enableInlineMath === true,
    enableFrontmatter: merged.enableFrontmatter === true,
    mentionResolvers,
    operation,
  });
}

function resolveMentionResolvers(
  value: MentionResolvers | undefined,
): MentionResolvers | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigurationError("mentionResolvers must be a plain object", {
      code: "invalid_mention_resolvers",
      stage: "configuration",
    });
  }
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  let resolveUser: unknown;
  let resolveChannel: unknown;
  try {
    prototype = Object.getPrototypeOf(value);
    keys = Object.keys(value);
    resolveUser = Reflect.get(value, "resolveUser");
    resolveChannel = Reflect.get(value, "resolveChannel");
  } catch (cause) {
    throw new ConfigurationError("mentionResolvers could not be inspected", {
      code: "invalid_mention_resolvers",
      stage: "configuration",
      cause,
    });
  }
  if (
    (prototype !== Object.prototype && prototype !== null) ||
    keys.some((key) => key !== "resolveUser" && key !== "resolveChannel") ||
    (resolveUser !== undefined && typeof resolveUser !== "function") ||
    (resolveChannel !== undefined && typeof resolveChannel !== "function")
  ) {
    throw new ConfigurationError("mentionResolvers is invalid", {
      code: "invalid_mention_resolvers",
      stage: "configuration",
    });
  }
  return Object.freeze({
    resolveUser:
      resolveUser === undefined
        ? undefined
        : (handle: string): string | undefined =>
            (resolveUser as (handle: string) => string | undefined).call(value, handle),
    resolveChannel:
      resolveChannel === undefined
        ? undefined
        : (name: string): string | undefined =>
            (resolveChannel as (name: string) => string | undefined).call(value, name),
  });
}

export function resolveRendererDescriptors(
  configured: ReadonlyArray<ImageRenderer> | undefined,
): ReadonlyArray<ImageRenderer> {
  if (configured !== undefined && !Array.isArray(configured)) {
    throw new ConfigurationError("renderers must be an array", {
      code: "invalid_renderer",
      stage: "configuration",
    });
  }
  let inputRenderers: ReadonlyArray<ImageRenderer>;
  try {
    inputRenderers = Object.freeze([...(configured ?? [])]);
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
      throw new ConfigurationError("Renderer descriptor is invalid", {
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
  return Object.freeze(resolvedRenderers);
}

function validateOwnedOptionValues(options: ConvertOptions | undefined): void {
  if (options === undefined) {
    return;
  }
  resolveCapabilities(options.capabilities, options.capabilityOverrides);
  if (
    options.overflow !== undefined &&
    options.overflow !== OverflowMode.Degrade &&
    options.overflow !== OverflowMode.Split
  ) {
    throw new ConfigurationError('Invalid overflow mode; use "degrade" or "split".');
  }
  if (
    options.strategy !== undefined &&
    options.strategy !== ConversionStrategy.RichTextFirst &&
    options.strategy !== ConversionStrategy.MarkdownBlock
  ) {
    throw new ConfigurationError('Invalid strategy; use "rich-text-first" or "markdown-block".');
  }
  resolveRendererDescriptors(options.renderers);
  validateUploader(options.uploader);
  if (options.enableMath !== undefined && typeof options.enableMath !== "boolean") {
    throw new ConfigurationError("enableMath must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  if (options.enableInlineMath !== undefined && typeof options.enableInlineMath !== "boolean") {
    throw new ConfigurationError("enableInlineMath must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  if (options.enableFrontmatter !== undefined && typeof options.enableFrontmatter !== "boolean") {
    throw new ConfigurationError("enableFrontmatter must be boolean", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  resolveMentionResolvers(options.mentionResolvers);
}

function validateUploader(uploader: SlackUploader | undefined): void {
  if (uploader === undefined) {
    return;
  }
  try {
    if (
      (typeof uploader !== "object" && typeof uploader !== "function") ||
      uploader === null ||
      typeof Reflect.get(uploader, "upload") !== "function"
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
