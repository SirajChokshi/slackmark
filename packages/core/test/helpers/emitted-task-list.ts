import type { List } from "mdast";
import { assert } from "vitest";

import { convert, RemarkMarkdownParser, type ParserOptions } from "../../src/index.js";

const PARSER = new RemarkMarkdownParser();
const PARSER_OPTIONS = {
  enableFrontmatter: false,
  enableInlineMath: false,
  enableMath: false,
} as const satisfies ParserOptions;

export async function emittedTaskList(source: string): Promise<List> {
  const result = await convert(source, { capabilities: "latest" });
  const block = result.blocks[0];
  assert(block?.type === "markdown", "expected a markdown task-list block");

  const root = await PARSER.parse(block.text, PARSER_OPTIONS);
  const list = root.children[0];
  assert(
    root.children.length === 1 && list?.type === "list",
    "expected emitted markdown to reparse as one list",
  );
  return list;
}
