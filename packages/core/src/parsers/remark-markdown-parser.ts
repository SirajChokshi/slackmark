import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { GfmTableParseComplexityError } from "../errors.js";
import type { MarkdownParser, ParserOptions } from "../types.js";

import { createAttentionBudgetExtension } from "./attention-complexity.js";
import { findGfmTableComplexityRisk } from "./gfm-table-complexity.js";

/**
 * Default markdown parser wrapping the unified/remark pipeline.
 *
 * Rejects explicit superlinear parser shapes before their expensive resolver.
 * `SlackMarkConverter` catches these errors and applies the configured
 * capability and message-budget fallback ladder to the original source.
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

    const processor = unified().use(remarkParse).use(remarkGfm);
    processor.data("micromarkExtensions", [createAttentionBudgetExtension()]);
    if (options.enableFrontmatter) {
      processor.use(remarkFrontmatter, ["yaml", "toml"]);
    }
    if (options.enableMath) {
      processor.use(remarkMath, { singleDollarTextMath: options.enableInlineMath });
    }
    return processor.parse(markdown) as Root;
  }
}
