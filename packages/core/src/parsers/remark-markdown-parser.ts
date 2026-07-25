import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

import type { MarkdownParser, ParserOptions } from "../types.js";

/**
 * Default markdown parser wrapping the unified/remark pipeline.
 */
export class RemarkMarkdownParser implements MarkdownParser {
  async parse(markdown: string, options: ParserOptions): Promise<Root> {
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
