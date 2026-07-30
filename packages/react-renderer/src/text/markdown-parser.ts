import type { Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

const MARKDOWN_PROCESSOR = unified().use(remarkParse).use(remarkGfm).freeze();

/**
 * Parse CommonMark plus GFM synchronously with the same universal stack used
 * by slackmark core, without introducing a package dependency cycle.
 */
export function parseMarkdown(markdown: string): Root {
  return MARKDOWN_PROCESSOR.parse(markdown) as Root;
}
