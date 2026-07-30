import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { GfmTableParseComplexityError } from "../errors.js";
import type { MarkdownParser, ParserOptions } from "../types.js";

import { findGfmTableComplexityRisk } from "./gfm-table-complexity.js";

/** Parse canonical CommonMark without repository extensions. */
export function parseCommonMarkAst(markdown: string): Root {
  return unified().use(remarkParse).parse(markdown) as Root;
}

/**
 * Parse Markdown with the same remark configuration as the public parser.
 *
 * Callers that accept untrusted source must apply the relevant complexity
 * guards before calling this synchronous helper.
 */
export function parseMarkdownAst(markdown: string, options: ParserOptions): Root {
  const processor = unified().use(remarkParse).use(remarkGfm);
  if (options.enableFrontmatter) {
    processor.use(remarkFrontmatter, ["yaml", "toml"]);
  }
  if (options.enableMath) {
    processor.use(remarkMath, { singleDollarTextMath: options.enableInlineMath });
  }
  return processor.parse(markdown) as Root;
}

/**
 * Default markdown parser wrapping the unified/remark pipeline.
 *
 * Rejects with {@link GfmTableParseComplexityError} before remark when a table
 * exceeds the bounded parser-work limits. The caller still owns the unchanged
 * source; `SlackMarkConverter` catches this error and emits its source fallback.
 */
export class RemarkMarkdownParser implements MarkdownParser {
  async parse(markdown: string, options: ParserOptions): Promise<Root> {
    const tableRisk = findGfmTableComplexityRisk(markdown);
    if (tableRisk !== undefined) {
      throw new GfmTableParseComplexityError(
        tableRisk.kind,
        tableRisk.line,
        tableRisk.observed,
        tableRisk.limit,
      );
    }

    return parseMarkdownAst(markdown, options);
  }
}
