import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { DelimiterParseComplexityError, GfmTableParseComplexityError } from "../errors.js";
import type { MarkdownParser, ParserOptions } from "../types.js";

import { findDelimiterComplexityRisk } from "./delimiter-complexity.js";
import { findGfmTableComplexityRisk } from "./gfm-table-complexity.js";

/**
 * Default markdown parser wrapping the unified/remark pipeline.
 *
 * Rejects explicit superlinear parser shapes before remark. The caller still
 * owns the unchanged source; `SlackMarkConverter` catches these errors and
 * emits its source fallback.
 */
export class RemarkMarkdownParser implements MarkdownParser {
  async parse(markdown: string, options: ParserOptions): Promise<Root> {
    const delimiterRisk = findDelimiterComplexityRisk(markdown);
    if (delimiterRisk !== undefined) {
      throw new DelimiterParseComplexityError(
        delimiterRisk.line,
        delimiterRisk.observed,
        delimiterRisk.limit,
      );
    }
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
    if (options.enableFrontmatter) {
      processor.use(remarkFrontmatter, ["yaml", "toml"]);
    }
    if (options.enableMath) {
      processor.use(remarkMath, { singleDollarTextMath: options.enableInlineMath });
    }
    return processor.parse(markdown) as Root;
  }
}
