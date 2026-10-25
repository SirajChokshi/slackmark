import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { GfmTableParseComplexityError } from "../errors.js";
import type { MarkdownParser, ParserOptions } from "../types.js";

import { findGfmTableComplexityRisk } from "./gfm-table-complexity.js";
import { reinterpretNumberedLabels } from "./numbered-labels.js";

/**
 * Default markdown parser wrapping the unified/remark pipeline.
 *
 * Rejects with {@link GfmTableParseComplexityError} before remark when a table
 * exceeds the bounded parser-work limits. Fenced code is admitted only while
 * its opening blockquote or list/footnote container continues, so mixed
 * containers cannot skip the bound. The caller still owns the unchanged
 * source; `SlackMarkConverter` catches this error and emits its source fallback.
 *
 * Ordered `list` nodes in the returned tree always use lazy `1.` numbering or
 * sequential `start, start + 1, ...` numbering that Slack can reproduce without
 * altering the author's numbers. Non-sequential or same-line numbered labels
 * are rewritten into paragraph text.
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
    if (options.enableFrontmatter) {
      processor.use(remarkFrontmatter, ["yaml", "toml"]);
    }
    if (options.enableMath) {
      processor.use(remarkMath, { singleDollarTextMath: options.enableInlineMath });
    }
    return reinterpretNumberedLabels(processor.parse(markdown) as Root, markdown);
  }
}
