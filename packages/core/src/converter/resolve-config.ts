import { resolveCapabilities } from "../capabilities/capabilities.js";
import type { ResolvedConfig } from "../budget/conversion-context.js";
import { ConfigurationError } from "../errors.js";
import {
  ConversionStrategy,
  OverflowMode,
  type ConvertOptions,
  type ImageRenderer,
} from "../types.js";

const RENDERER_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/u;

/**
 * Merge defaults + per-call options into a frozen ResolvedConfig.
 */
export function resolveConfig(
  defaults: ConvertOptions,
  overrides: ConvertOptions | undefined,
): ResolvedConfig {
  const merged: ConvertOptions = {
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

  const renderers: ReadonlyArray<ImageRenderer> = Object.freeze([...(merged.renderers ?? [])]);
  for (const renderer of renderers) {
    if (
      typeof renderer.id !== "string" ||
      !RENDERER_ID_RE.test(renderer.id) ||
      (renderer.output !== "url" && renderer.output !== "bytes" && renderer.output !== "both")
    ) {
      throw new ConfigurationError("Renderer id or output capability is invalid", {
        code: "invalid_renderer",
        stage: "configuration",
      });
    }
  }
  if (
    merged.deadline !== undefined &&
    (!Number.isFinite(merged.deadline) || merged.deadline <= 0)
  ) {
    throw new ConfigurationError("deadline must be a positive Unix timestamp in milliseconds", {
      code: "invalid_deadline",
      stage: "configuration",
    });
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
    signal: merged.signal,
    deadline: merged.deadline,
  });
}
