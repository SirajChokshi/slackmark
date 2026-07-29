import type { Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";

import {
  createConverter,
  isDelimiterParseComplexityError,
  RemarkMarkdownParser,
  type ParserOptions,
} from "../src/index.js";
import { ALTERNATING_DELIMITER_RUN_MAX_CHARS } from "../src/parsers/delimiter-complexity.js";

const PARSER_OPTIONS = {
  enableMath: false,
  enableInlineMath: false,
  enableFrontmatter: false,
} as const satisfies ParserOptions;

describe("alternating delimiter parser complexity guard", () => {
  it("parses the exact limit and rejects the next alternating delimiter", async () => {
    const parser = new RemarkMarkdownParser();
    const atLimit = alternatingDelimiters(ALTERNATING_DELIMITER_RUN_MAX_CHARS);
    await expect(parser.parse(atLimit, PARSER_OPTIONS)).resolves.toMatchObject({
      type: "root",
    });

    const aboveLimit = alternatingDelimiters(ALTERNATING_DELIMITER_RUN_MAX_CHARS + 1);
    const error = await captureError(parser.parse(aboveLimit, PARSER_OPTIONS));

    expect(isDelimiterParseComplexityError(error)).toBe(true);
    if (!isDelimiterParseComplexityError(error)) {
      throw new Error("Expected DelimiterParseComplexityError");
    }
    expect(error).toMatchObject({
      name: "DelimiterParseComplexityError",
      code: "delimiter_parse_budget_exceeded",
      stage: "parse",
      retryable: false,
      line: 1,
      observed: ALTERNATING_DELIMITER_RUN_MAX_CHARS + 1,
      limit: ALTERNATING_DELIMITER_RUN_MAX_CHARS,
    });
  });

  it("keeps total conversion, unchanged source, and structured degradation", async () => {
    const source = `ordinary lead\n${alternatingDelimiters(
      ALTERNATING_DELIMITER_RUN_MAX_CHARS + 1,
    )}`;
    const result = await createConverter().convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.degradations).toContainEqual({
      nodeType: "emphasis",
      from: `${String(ALTERNATING_DELIMITER_RUN_MAX_CHARS + 1)} alternating delimiters`,
      to: "markdown",
      reason: `Alternating emphasis delimiter run exceeds parser safety limit of ${String(
        ALTERNATING_DELIMITER_RUN_MAX_CHARS,
      )} characters; emitted source fallback`,
      path: "line[2]",
      details: {
        code: "delimiter_parse_budget_exceeded",
        stage: "parse",
        retryable: false,
      },
    });

    const injected = createConverter({ parser: new RemarkMarkdownParser() });
    expect((await injected.convert(source)).blocks).toEqual(result.blocks);
  });

  it.each([
    "*_nested emphasis_* and **strong**",
    "***bold and italic*** plus _ordinary emphasis_",
    String.raw`escaped \*\_\*\_ delimiters`,
    "`*_literal code_*` and [*_linked_*](https://example.com)",
    `${"*_word_* ".repeat(300)}done`,
  ])("leaves normal emphasis combinations on the upstream parser: %s", async (source) => {
    const guarded = await new RemarkMarkdownParser().parse(source, PARSER_OPTIONS);
    const raw = rawParse(source);

    expect(guarded).toEqual(raw);
  });

  it("ignores the measured delimiter family inside fenced and indented code", async () => {
    const delimiters = alternatingDelimiters(ALTERNATING_DELIMITER_RUN_MAX_CHARS + 1);
    const parser = new RemarkMarkdownParser();

    const fenced = await parser.parse(`\`\`\`text\n${delimiters}\n\`\`\``, PARSER_OPTIONS);
    const indented = await parser.parse(`    ${delimiters}`, PARSER_OPTIONS);

    expect(fenced.children[0]?.type).toBe("code");
    expect(indented.children[0]?.type).toBe("code");
  });

  it("matches raw remark for a deterministic randomized ordinary corpus", async () => {
    const parser = new RemarkMarkdownParser();
    const random = mulberry32(0x5a17c0de);
    const fragments = [
      "plain words",
      "*emphasis*",
      "_emphasis_",
      "**strong**",
      "***nested***",
      String.raw`\*literal\*`,
      "[label](https://example.com)",
      "`*_code_*`",
      "~~deleted~~",
      ":wave:",
    ] as const;

    for (let document = 0; document < 200; document += 1) {
      const parts: string[] = [];
      const count = 1 + Math.floor(random() * 20);
      for (let index = 0; index < count; index += 1) {
        parts.push(fragments[Math.floor(random() * fragments.length)] ?? "plain words");
      }
      const source = parts.join(random() < 0.5 ? " " : "\n\n");
      expect(await parser.parse(source, PARSER_OPTIONS)).toEqual(rawParse(source));
    }
  });
});

function alternatingDelimiters(length: number): string {
  return Array.from({ length }, (_value, index) => (index % 2 === 0 ? "*" : "_")).join("");
}

function rawParse(markdown: string): Root {
  return unified().use(remarkParse).use(remarkGfm).parse(markdown) as Root;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return (): number => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
