// @vitest-environment node

import type { Root } from "mdast";
import { RemarkMarkdownParser } from "slackmark";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownDocumentView } from "../src/text/MarkdownAst.js";
import { MARKDOWN_DELIMITER_SEQUENCE_MAX } from "../src/constants.js";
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
  "~single strike~ and ~~double strike~~",
  "***combined attention*** and ~~**mixed**~~",
  "[<https://inner.example|inner>](https://outer.example)",
  String.raw`\~literal\~ \_literal\_ \*literal\*`,
  "before \u0000 after <@ULIVE>",
  "> quote\n>\n> - nested\n> - list",
  "[reference label][target]\n\n[target]: https://example.com",
  "www.example.com test@example.com",
  "&lt;@ENC>\r\n<@LIVE>",
  "\\<@ESC>\r<@LIVE>",
  "**&lt;@ENC>\r\n<@LIVE>**",
  "[\\<@ESC>\r<@LIVE>](https://example.com)",
  "`&lt;@CODE>\r\n<@CODE2>`",
  "&#91;closed] separated label](https://live.example)",
  "&#91;closed] &#91;literal](https://literal.example)",
] as const;

const GENERATED_FRAGMENT_VARIANTS = 8;

describe("direct Markdown parser differential", () => {
  it("matches the remark wrapper AST and rendering across 5k deterministic documents", async () => {
    const referenceParser = new RemarkMarkdownParser();

    for (let index = 0; index < CORPUS_SIZE; index += 1) {
      const generated = randomizedDocument(index);
      const source = index % 2 === 0 ? `\uFEFF${generated}` : generated;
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

  it.each([
    ["attention", "*x* ".repeat(MARKDOWN_DELIMITER_SEQUENCE_MAX / 2)],
    ["strikethrough", "~x~ ".repeat(MARKDOWN_DELIMITER_SEQUENCE_MAX / 2)],
    ["links", "[*x*](x) ".repeat(MARKDOWN_DELIMITER_SEQUENCE_MAX / 2)],
  ] as const)("preserves canonical %s grammar at the sequence ceiling", async (_name, source) => {
    const referenceParser = new RemarkMarkdownParser();
    const direct = parseMarkdown(source);
    const reference = await referenceParser.parse(source, {
      enableFrontmatter: false,
      enableInlineMath: false,
      enableMath: false,
    });

    expect(direct).toEqual(reference);
  });
});

function randomizedDocument(seed: number): string {
  let state = (seed + 1) >>> 0;
  const count = 1 + (next() % 5);
  const fragments: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const variant = next() % (FRAGMENTS.length + GENERATED_FRAGMENT_VARIANTS);
    fragments.push(
      variant < FRAGMENTS.length
        ? (FRAGMENTS[variant] ?? "")
        : generatedFragment(variant - FRAGMENTS.length, next),
    );
  }
  return fragments.join("\n\n");

  function next(): number {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state;
  }
}

function generatedFragment(variant: number, next: () => number): string {
  const marker = ["*", "_", "~"][next() % 3] ?? "*";
  const count = 1 + (next() % 8);
  switch (variant) {
    case 0:
      return `${marker}paired ${String(next() % 100)}${marker} `.repeat(count);
    case 1:
      return `word${marker} `.repeat(count);
    case 2:
      return `\`${marker.repeat(count)} <@U123>\``;
    case 3:
      return ["```text", `${marker.repeat(count)} <@U123>`, "```"].join("\n");
    case 4:
      return `[${marker}label${marker}](https://example.com/${String(next() % 100)})`;
    case 5: {
      const columns = 2 + (next() % 4);
      return [
        Array.from(
          { length: columns },
          (_value, index) => `${marker}h${String(index)}${marker}`,
        ).join("|"),
        Array.from({ length: columns }, () => "---").join("|"),
        Array.from({ length: columns }, () => `\`${marker}\``).join("|"),
      ].join("\n");
    }
    case 6:
      return `${"> ".repeat(count)}nested ${marker}content${marker}`;
    case 7:
      return `😀 &lt;@U${String(next() % 100)}&gt; \u0000\\<@U${String(next() % 100)}>`;
    default:
      throw new Error(`Unhandled generated fragment variant: ${String(variant)}`);
  }
}

function render(root: Root, source: string): string {
  return renderToStaticMarkup(<MarkdownDocumentView root={root} source={source} />);
}
