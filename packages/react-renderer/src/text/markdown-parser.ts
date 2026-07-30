import type { Root } from "mdast";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { fromMarkdown } from "mdast-util-from-markdown";

import { MARKDOWN_CUMULATIVE_MAX_CHARS } from "../constants.js";
import {
  createBoundedMarkdownExtensions,
  isMarkdownWorkBudgetError,
} from "./markdown-work-bounds.js";

/**
 * Parse CommonMark plus GFM directly through the canonical micromark/mdast
 * stack. Work-budget failures return no tree so the renderer can show the
 * original source without entering a known superlinear resolver.
 */
export function parseMarkdown(markdown: string): Root | undefined {
  if (markdown.length > MARKDOWN_CUMULATIVE_MAX_CHARS) {
    return undefined;
  }
  try {
    return fromMarkdown(markdown, {
      extensions: [...createBoundedMarkdownExtensions(markdown)],
      mdastExtensions: [gfmFromMarkdown()],
    });
  } catch (error) {
    if (isMarkdownWorkBudgetError(error)) {
      return undefined;
    }
    throw error;
  }
}
