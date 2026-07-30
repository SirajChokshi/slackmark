import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";

import { styles } from "../styles.js";
import { MarkdownDocumentView } from "./MarkdownAst.js";
import { parseMarkdown } from "./markdown-parser.js";

export { tokenizeMarkdown } from "./markdown-tokenizer.js";

export interface MarkdownProps {
  readonly markdown: string;
}

export function Markdown({ markdown }: MarkdownProps): ReactElement {
  return (
    <div {...stylex.props(styles.markdown)}>
      <MarkdownDocumentView root={parseMarkdown(markdown)} source={markdown} />
    </div>
  );
}
