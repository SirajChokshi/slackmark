// @vitest-environment node

import type { Root } from "mdast";
import { RemarkMarkdownParser } from "slackmark";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownDocumentView } from "../src/text/MarkdownAst.js";
import { parseMarkdown } from "../src/text/markdown-parser.js";

const CORPUS_SIZE = 5_000;
const FRAGMENTS = [
  "plain text with foo_bar_baz",
  "**strong *nested* text** and ~~deleted~~",
  "[**label**](https://example.com/a_(b))",
  String.raw`\*literal\* \<@U123> \:wave:`,
  "`&amp; <@U123> :wave:`",
  "1. [x] ordered task\n2. nested item",
  "- first\n\n  second",
  "> quoted **text**",
  "| a | b |\n| :--- | ---: |\n| c \\| d | `e|f` |",
  "&lt;@U123&gt; &#58;wave&#58;",
  "<em>literal html</em>",
  "![alt](https://example.com/image.png)",
] as const;

describe("direct Markdown parser differential", () => {
  it("matches the remark wrapper AST and rendering across 5k deterministic documents", async () => {
    const referenceParser = new RemarkMarkdownParser();

    for (let index = 0; index < CORPUS_SIZE; index += 1) {
      const source = randomizedDocument(index);
      const direct = parseMarkdown(source);
      const reference = await referenceParser.parse(source, {
        enableFrontmatter: false,
        enableInlineMath: false,
        enableMath: false,
      });

      expect(direct, `direct parse ${String(index)}`).toBeDefined();
      if (direct === undefined) {
        throw new Error(
          `Direct parser unexpectedly applied a fallback at document ${String(index)}`,
        );
      }
      expect(direct, `AST ${String(index)}`).toEqual(reference);
      expect(render(direct, source), `render ${String(index)}`).toBe(render(reference, source));
    }
  }, 30_000);
});

function randomizedDocument(seed: number): string {
  let state = (seed + 1) >>> 0;
  const count = 1 + (next() % 5);
  const fragments: string[] = [];
  for (let index = 0; index < count; index += 1) {
    fragments.push(FRAGMENTS[next() % FRAGMENTS.length] ?? "");
  }
  return fragments.join("\n\n");

  function next(): number {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state;
  }
}

function render(root: Root, source: string): string {
  return renderToStaticMarkup(<MarkdownDocumentView root={root} source={source} />);
}
