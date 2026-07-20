import { resolveCapabilities } from "../capabilities/capabilities.js";
import type { ResolvedConfig } from "../budget/conversion-context.js";
import { ConfigurationError } from "../errors.js";
import {
  ConversionStrategy,
  OverflowMode,
  type ConvertOptions,
  type ImageRenderer,
} from "../types.js";

export interface ResolveConfigInput {
  readonly defaults: ConvertOptions;
  readonly overrides: ConvertOptions | undefined;
}

/**
 * Merge defaults + per-call options into a frozen ResolvedConfig.
 */
export function resolveConfig(input: ResolveConfigInput): ResolvedConfig {
  const merged: ConvertOptions = {
    ...input.defaults,
    ...input.overrides,
    capabilityOverrides: {
      ...input.defaults.capabilityOverrides,
      ...input.overrides?.capabilityOverrides,
    },
    renderers: input.overrides?.renderers ?? input.defaults.renderers,
    uploader: input.overrides?.uploader ?? input.defaults.uploader,
    mentionResolvers: input.overrides?.mentionResolvers ?? input.defaults.mentionResolvers,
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

  const renderers: ReadonlyArray<ImageRenderer> = merged.renderers ?? [];

  return Object.freeze({
    capabilities,
    overflow,
    strategy,
    renderers,
    uploader: merged.uploader,
    enableMath: merged.enableMath === true,
    enableFrontmatter: merged.enableFrontmatter === true,
    mentionResolvers: merged.mentionResolvers,
  });
}
