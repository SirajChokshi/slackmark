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
  ATTENTION_RESOLVER_WORK_MAX,
  createAttentionBudgetExtension,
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
const DISPLAY_MATH_PARSER_OPTIONS = {
  ...DEFAULT_PARSER_OPTIONS,
  enableMath: true,
} as const satisfies ParserOptions;
const ALL_EXTENSION_PARSER_OPTIONS = {
  enableMath: true,
  enableInlineMath: true,
  enableFrontmatter: true,
} as const satisfies ParserOptions;
const FIRST_WORK_OVER_BUDGET = ATTENTION_RESOLVER_WORK_MAX + 1;
const PATHOLOGICAL_DELIMITERS = alternatingDelimiters(4_000);
const EXACT_FIXTURE_WORK = 1_616;
const DIFFERENTIAL_DOCUMENTS = Number.parseInt(
  process.env["SLACKMARK_ATTENTION_DIFFERENTIAL_DOCUMENTS"] ?? "200",
  10,
);

describe("micromark attention resolver work budget", () => {
  it("enforces the exact deterministic work boundary", () => {
    const source = "a* a* a* ";
    expect(rawParseWithWorkLimit(source, EXACT_FIXTURE_WORK)).toEqual(
      rawParse(source, DEFAULT_PARSER_OPTIONS),
    );

    const error = captureThrow(() => rawParseWithWorkLimit(source, EXACT_FIXTURE_WORK - 1));
    expect(isAttentionParseBudgetError(error)).toBe(true);
    if (!isAttentionParseBudgetError(error)) {
      throw new Error("Expected private attention parse-budget sentinel");
    }
    expect(error).toMatchObject({
      name: "AttentionParseBudgetError",
      code: "attention_resolver_work_budget_exceeded",
      stage: "parse",
      retryable: false,
      line: 1,
      observedResolverWork: EXACT_FIXTURE_WORK,
      resolverWorkLimit: EXACT_FIXTURE_WORK - 1,
    });
  });

  it.each([
    ["alternating", alternatingDelimiters],
    ["close-only", closeOnlyAttention],
    ["event-heavy links", eventHeavyAttention],
  ] as const)(
    "bounds actual event-array operations for the %s family",
    async (_name, sourceForSequenceCount) => {
      const error = await captureError(
        new RemarkMarkdownParser().parse(sourceForSequenceCount(4_000), DEFAULT_PARSER_OPTIONS),
      );
      expect(isAttentionParseBudgetError(error)).toBe(true);
      if (!isAttentionParseBudgetError(error)) {
        throw new Error("Expected private attention parse-budget sentinel");
      }
      expect(error).toMatchObject({
        name: "AttentionParseBudgetError",
        code: "attention_resolver_work_budget_exceeded",
        stage: "parse",
        retryable: false,
        line: 1,
        observedResolverWork: FIRST_WORK_OVER_BUDGET,
        resolverWorkLimit: ATTENTION_RESOLVER_WORK_MAX,
      });
    },
  );

  it.each([
    ["alternating", alternatingDelimiters(400), 40],
    ["close-only", closeOnlyAttention(200), 40],
    ["event-heavy links", eventHeavyAttention(100), 20],
  ])(
    "aggregates %s event operations across segmented paragraphs",
    async (_name, paragraph, count) => {
      const source = Array.from({ length: count }, () => paragraph).join("\n\n");
      const error = await captureError(
        new RemarkMarkdownParser().parse(source, DEFAULT_PARSER_OPTIONS),
      );

      expect(isAttentionParseBudgetError(error)).toBe(true);
    },
  );

  it("creates an independent ledger for every sequential and concurrent parse", async () => {
    const source = pairedAttention(2_400);
    const parser = new RemarkMarkdownParser();

    const expected = rawParse(source, DEFAULT_PARSER_OPTIONS);
    await expect(parser.parse(source, DEFAULT_PARSER_OPTIONS)).resolves.toEqual(expected);
    await expect(parser.parse(source, DEFAULT_PARSER_OPTIONS)).resolves.toEqual(expected);
    await expect(
      Promise.all([
        parser.parse(source, DEFAULT_PARSER_OPTIONS),
        parser.parse(source, DEFAULT_PARSER_OPTIONS),
      ]),
    ).resolves.toHaveLength(2);
  });

  it.each([
    ["bare run", PATHOLOGICAL_DELIMITERS, 1],
    ["trailing space", `${PATHOLOGICAL_DELIMITERS} `, 1],
    ["trailing content", `${PATHOLOGICAL_DELIMITERS} suffix`, 1],
    ["surrounding text", `prefix ${PATHOLOGICAL_DELIMITERS} suffix`, 1],
    ["heading", `# ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["blockquote", `> ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["list item", `- ${PATHOLOGICAL_DELIMITERS}`, 1],
    ["close-only run", closeOnlyAttention(4_000), 1],
    ["invalid backtick fence info", `\`\`\`bad\`info\n${PATHOLOGICAL_DELIMITERS}\n\`\`\``, 2],
  ])("bounds canonical attention resolver work for %s", async (_name, source, line) => {
    const error = await captureError(
      new RemarkMarkdownParser().parse(source, DEFAULT_PARSER_OPTIONS),
    );

    expect(error).toMatchObject({
      name: "AttentionParseBudgetError",
      line,
      observedResolverWork: FIRST_WORK_OVER_BUDGET,
      resolverWorkLimit: ATTENTION_RESOLVER_WORK_MAX,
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
    ["enabled display math", `$$\n${PATHOLOGICAL_DELIMITERS}\n$$`, DISPLAY_MATH_PARSER_OPTIONS],
    ["enabled inline math", `$${PATHOLOGICAL_DELIMITERS}$`, ALL_EXTENSION_PARSER_OPTIONS],
  ])("leaves %s to canonical literal-region parsing", async (_name, source, options) => {
    const guarded = await new RemarkMarkdownParser().parse(source, options);

    expect(guarded).toEqual(rawParse(source, options));
  });

  it("preserves combined frontmatter, math, and GFM plugin ordering", async () => {
    const source = `---
title: ${PATHOLOGICAL_DELIMITERS}
---

$$
${PATHOLOGICAL_DELIMITERS}
$$

$${PATHOLOGICAL_DELIMITERS}$

\`${PATHOLOGICAL_DELIMITERS}\`

\`\`\`text
${PATHOLOGICAL_DELIMITERS}
\`\`\`

<script>
${PATHOLOGICAL_DELIMITERS}
</script>

~~deleted~~

| A | B |
| - | - |
| 1 | 2 |

- [x] done`;
    const guarded = await new RemarkMarkdownParser().parse(source, ALL_EXTENSION_PARSER_OPTIONS);

    expect(guarded).toEqual(rawParse(source, ALL_EXTENSION_PARSER_OPTIONS));
    expect(guarded.children.map((child) => child.type)).toEqual(
      expect.arrayContaining(["yaml", "math", "code", "html", "table", "list"]),
    );
    expect(
      guarded.children.some(
        (child) =>
          child.type === "paragraph" &&
          child.children.some((grandchild) => grandchild.type === "inlineMath"),
      ),
    ).toBe(true);
  });

  it("respects disabled frontmatter and math parser options", async () => {
    const parser = new RemarkMarkdownParser();
    const frontmatter = `---\n${PATHOLOGICAL_DELIMITERS}\n---\nbody`;
    const math = `$$\n${PATHOLOGICAL_DELIMITERS}\n$$`;

    expect(
      isAttentionParseBudgetError(
        await captureError(parser.parse(frontmatter, DEFAULT_PARSER_OPTIONS)),
      ),
    ).toBe(true);
    expect(
      isAttentionParseBudgetError(await captureError(parser.parse(math, DEFAULT_PARSER_OPTIONS))),
    ).toBe(true);
  });

  it("keeps large realistic paired-emphasis documents below the operation bound", async () => {
    const manyParagraphs = Array.from(
      { length: 800 },
      (_value, index) => `Paragraph ${String(index)} has *alpha* and _beta_.`,
    ).join("\n\n");
    const oneParagraph = `${pairedAttention(2_400)}done`;
    const segmentedPairs = Array.from({ length: 40 }, () => pairedAttention(225)).join("\n\n");
    const parser = new RemarkMarkdownParser();

    expect(await parser.parse(manyParagraphs, DEFAULT_PARSER_OPTIONS)).toEqual(
      rawParse(manyParagraphs, DEFAULT_PARSER_OPTIONS),
    );
    expect(await parser.parse(oneParagraph, DEFAULT_PARSER_OPTIONS)).toEqual(
      rawParse(oneParagraph, DEFAULT_PARSER_OPTIONS),
    );
    expect(await parser.parse(segmentedPairs, DEFAULT_PARSER_OPTIONS)).toEqual(
      rawParse(segmentedPairs, DEFAULT_PARSER_OPTIONS),
    );
  });

  it("keeps total conversion, original source, and resolver-work degradation", async () => {
    const source = `prefix ${PATHOLOGICAL_DELIMITERS} suffix`;
    const result = await createConverter().convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.degradations).toContainEqual({
      nodeType: "document",
      from: `${String(FIRST_WORK_OVER_BUDGET)} weighted resolver event operations`,
      to: "markdown",
      reason: `Markdown attention resolver exceeds safety budget of ${String(
        ATTENTION_RESOLVER_WORK_MAX,
      )} weighted event operations; applying source fallback`,
      path: "line[1]",
      details: {
        code: "attention_resolver_work_budget_exceeded",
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
          from: `${String(FIRST_WORK_OVER_BUDGET)} weighted resolver event operations`,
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
          details: expect.objectContaining({
            code: "attention_resolver_work_budget_exceeded",
          }),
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

  it(`matches raw remark for ${String(
    DIFFERENTIAL_DOCUMENTS,
  )} deterministic randomized ordinary documents`, async () => {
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

    for (let document = 0; document < DIFFERENTIAL_DOCUMENTS; document += 1) {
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
  }, 15_000);
});

function alternatingDelimiters(length: number): string {
  return Array.from({ length }, (_value, index) => (index % 2 === 0 ? "*" : "_")).join("");
}

function closeOnlyAttention(sequenceCount: number): string {
  return "a* ".repeat(sequenceCount);
}

function eventHeavyAttention(sequenceCount: number): string {
  return "[x](u)a* ".repeat(sequenceCount);
}

function pairedAttention(pairCount: number): string {
  return "*word* ".repeat(pairCount);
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

function rawParseWithWorkLimit(markdown: string, workLimit: number): Root {
  const processor = unified().use(remarkParse).use(remarkGfm);
  processor.data("micromarkExtensions", [createAttentionBudgetExtension(workLimit)]);
  return processor.parse(markdown) as Root;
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

function captureThrow(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("Expected function to throw");
}
