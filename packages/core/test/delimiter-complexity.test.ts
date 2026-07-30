import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";

import {
  convertToMessages,
  createConverter,
  RemarkMarkdownParser,
  type ParserOptions,
} from "../src/index.js";
import { MARKDOWN_CUMULATIVE_MAX_CHARS } from "../src/constants.js";
import {
  AMBIGUOUS_ATTENTION_RUN_MAX,
  isAttentionParseBudgetError,
} from "../src/parsers/attention-complexity.js";

const DEFAULT_PARSER_OPTIONS = {
  enableMath: false,
  enableInlineMath: false,
  enableFrontmatter: false,
} as const satisfies ParserOptions;
const FRONTMATTER_PARSER_OPTIONS = {
  ...DEFAULT_PARSER_OPTIONS,
  enableFrontmatter: true,
} as const satisfies ParserOptions;
const MATH_PARSER_OPTIONS = {
  ...DEFAULT_PARSER_OPTIONS,
  enableMath: true,
} as const satisfies ParserOptions;
const PATHOLOGICAL_DELIMITERS = alternatingDelimiters(4_000);
const FIRST_OVER_BUDGET = AMBIGUOUS_ATTENTION_RUN_MAX + 1;

describe("micromark attention resolver budget", () => {
  it("parses the exact ambiguous-run limit and rejects the next run", async () => {
    const parser = new RemarkMarkdownParser();
    const atLimit = alternatingDelimiters(AMBIGUOUS_ATTENTION_RUN_MAX + 2);
    await expect(parser.parse(atLimit, DEFAULT_PARSER_OPTIONS)).resolves.toMatchObject({
      type: "root",
    });

    const aboveLimit = alternatingDelimiters(AMBIGUOUS_ATTENTION_RUN_MAX + 3);
    const error = await captureError(parser.parse(aboveLimit, DEFAULT_PARSER_OPTIONS));

    expect(isAttentionParseBudgetError(error)).toBe(true);
    if (!isAttentionParseBudgetError(error)) {
      throw new Error("Expected private attention parse-budget sentinel");
    }
    expect(error).toMatchObject({
      name: "AttentionParseBudgetError",
      code: "attention_parse_budget_exceeded",
      stage: "parse",
      retryable: false,
      line: 1,
      observed: FIRST_OVER_BUDGET,
      limit: AMBIGUOUS_ATTENTION_RUN_MAX,
    });
  });

  it.each([
    ["bare run", PATHOLOGICAL_DELIMITERS, 1],
    ["trailing space", `${PATHOLOGICAL_DELIMITERS} `, 1],
    ["trailing content", `${PATHOLOGICAL_DELIMITERS} suffix`, 1],
    ["surrounding text", `prefix ${PATHOLOGICAL_DELIMITERS} suffix`, 1],
    ["heading", `# ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["blockquote", `> ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["list item", `- ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["invalid backtick fence info", `\`\`\`bad\`info\n${PATHOLOGICAL_DELIMITERS}\n\`\`\``, 2],
  ])("bounds the canonical attention events for %s", async (_name, source, line) => {
    const error = await captureError(
      new RemarkMarkdownParser().parse(source, DEFAULT_PARSER_OPTIONS),
    );

    expect(error).toMatchObject({
      name: "AttentionParseBudgetError",
      line,
      observed: FIRST_OVER_BUDGET,
      limit: AMBIGUOUS_ATTENTION_RUN_MAX,
    });
  });

  it.each([
    ["inline code", `\`${PATHOLOGICAL_DELIMITERS}\``, DEFAULT_PARSER_OPTIONS],
    ["fenced code", `\`\`\`text\n${PATHOLOGICAL_DELIMITERS}\n\`\`\``, DEFAULT_PARSER_OPTIONS],
    ["indented code", `    ${PATHOLOGICAL_DELIMITERS}`, DEFAULT_PARSER_OPTIONS],
    [
      "list-contained fenced code",
      `- item\n\n  \`\`\`text\n  ${PATHOLOGICAL_DELIMITERS}\n  \`\`\``,
      DEFAULT_PARSER_OPTIONS,
    ],
    ["HTML block", `<script>\n${PATHOLOGICAL_DELIMITERS}\n</script>`, DEFAULT_PARSER_OPTIONS],
    [
      "enabled YAML frontmatter",
      `---\n${PATHOLOGICAL_DELIMITERS}\n---\nbody`,
      FRONTMATTER_PARSER_OPTIONS,
    ],
    ["enabled display math", `$$\n${PATHOLOGICAL_DELIMITERS}\n$$`, MATH_PARSER_OPTIONS],
  ])("leaves %s to canonical literal-region parsing", async (_name, source, options) => {
    const guarded = await new RemarkMarkdownParser().parse(source, options);

    expect(guarded).toEqual(rawParse(source, options));
  });

  it("respects disabled frontmatter and math parser options", async () => {
    const parser = new RemarkMarkdownParser();
    const frontmatter = `---\n${PATHOLOGICAL_DELIMITERS}\n---\nbody`;
    const math = `$$\n${PATHOLOGICAL_DELIMITERS}\n$$`;

    await expectBudgetError(parser.parse(frontmatter, DEFAULT_PARSER_OPTIONS));
    await expectBudgetError(parser.parse(math, DEFAULT_PARSER_OPTIONS));
  });

  it("does not budget ordinary unambiguous emphasis globally", async () => {
    const paragraphs = Array.from({ length: 1_100 }, () => "*word*").join("\n\n");
    const oneParagraph = `${"*word* ".repeat(1_100)}done`;
    const parser = new RemarkMarkdownParser();

    expect(await parser.parse(paragraphs, DEFAULT_PARSER_OPTIONS)).toEqual(
      rawParse(paragraphs, DEFAULT_PARSER_OPTIONS),
    );
    expect(await parser.parse(oneParagraph, DEFAULT_PARSER_OPTIONS)).toEqual(
      rawParse(oneParagraph, DEFAULT_PARSER_OPTIONS),
    );
  });

  it("keeps total conversion, original source, and document-level degradation", async () => {
    const source = `prefix ${PATHOLOGICAL_DELIMITERS} suffix`;
    const result = await createConverter().convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.degradations).toContainEqual({
      nodeType: "document",
      from: `${String(FIRST_OVER_BUDGET)} ambiguous attention runs`,
      to: "markdown",
      reason: `Markdown attention exceeds parser safety limit of ${String(
        AMBIGUOUS_ATTENTION_RUN_MAX,
      )} ambiguous runs; applying source fallback`,
      path: "line[1]",
      details: {
        code: "attention_parse_budget_exceeded",
        stage: "parse",
        retryable: false,
      },
    });

    const injected = createConverter({ parser: new RemarkMarkdownParser() });
    expect((await injected.convert(source)).blocks).toEqual(result.blocks);
  });

  it("applies the conservative capability fallback instead of promising source preservation", async () => {
    const source = `prefix ${PATHOLOGICAL_DELIMITERS} suffix`;
    const result = await createConverter({ capabilities: "conservative" }).convert(source);

    expect(result.blocks).toEqual([
      {
        type: "section",
        text: { type: "mrkdwn", text: "prefix suffix" },
      },
    ]);
    expect(result.degradations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          nodeType: "document",
          from: `${String(FIRST_OVER_BUDGET)} ambiguous attention runs`,
          to: "section",
        }),
        {
          nodeType: "document",
          from: "markdown-block",
          to: "section",
          reason: "markdownBlock capability off; emitting section fallback",
          path: "root",
        },
      ]),
    );
  });

  it("reports truncation when the fallback exceeds the markdown budget", async () => {
    const source = `${"a".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS - 1_000)}${PATHOLOGICAL_DELIMITERS}`;
    const result = await createConverter().convert(source);

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: source.slice(0, MARKDOWN_CUMULATIVE_MAX_CHARS),
      },
    ]);
    expect(result.degradations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          details: expect.objectContaining({ code: "attention_parse_budget_exceeded" }),
        }),
        {
          nodeType: "document",
          from: "markdown-block",
          to: "truncated",
          reason: "markdown 12k cumulative budget exhausted",
          path: "root",
        },
      ]),
    );
  });

  it("preserves the complete fallback when overflow splitting is requested", async () => {
    const source = `${"a".repeat(MARKDOWN_CUMULATIVE_MAX_CHARS - 1_000)}${PATHOLOGICAL_DELIMITERS}`;
    const result = await convertToMessages(source, { overflow: "split" });
    const emitted = result.messages.flatMap((message) =>
      message.blocks.map((block) => (block.type === "markdown" ? block.text : "")),
    );

    expect(emitted.join("")).toBe(source);
    expect(result.messages).toHaveLength(2);
    expect(result.degradations).not.toContainEqual(expect.objectContaining({ to: "truncated" }));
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
      expect(await parser.parse(source, DEFAULT_PARSER_OPTIONS)).toEqual(
        rawParse(source, DEFAULT_PARSER_OPTIONS),
      );
    }
  });
});

function alternatingDelimiters(length: number): string {
  return Array.from({ length }, (_value, index) => (index % 2 === 0 ? "*" : "_")).join("");
}

function rawParse(markdown: string, options: ParserOptions): Root {
  const processor = unified().use(remarkParse).use(remarkGfm);
  if (options.enableFrontmatter) {
    processor.use(remarkFrontmatter, ["yaml", "toml"]);
  }
  if (options.enableMath) {
    processor.use(remarkMath, { singleDollarTextMath: options.enableInlineMath });
  }
  return processor.parse(markdown) as Root;
}

async function expectBudgetError(promise: Promise<unknown>): Promise<void> {
  expect(isAttentionParseBudgetError(await captureError(promise))).toBe(true);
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
