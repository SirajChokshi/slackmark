import type { Root } from "mdast";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { fromMarkdown } from "mdast-util-from-markdown";

import {
  createAttentionBudgetExtension,
  createBoundedGfmExtension,
  isMarkdownWorkBudgetError,
} from "./markdown-work-bounds.js";

/**
 * Parse CommonMark plus GFM directly through the canonical micromark/mdast
 * stack. Work-budget failures return no tree so the renderer can show the
 * original source without entering a known superlinear resolver.
 */
export function parseMarkdown(markdown: string): Root | undefined {
  try {
    return fromMarkdown(markdown, {
      extensions: [createAttentionBudgetExtension(), createBoundedGfmExtension(markdown)],
      mdastExtensions: [gfmFromMarkdown()],
    });
  } catch (error) {
    if (isMarkdownWorkBudgetError(error)) {
      return undefined;
    }
    throw error;
  }
}
