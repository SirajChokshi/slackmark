import { describe, expect, it } from "vitest";

import {
  createConverter,
  isGfmTableParseComplexityError,
  RemarkMarkdownParser,
  type ParserOptions,
} from "../src/index.js";

const PARSER_OPTIONS = {
  enableMath: false,
  enableInlineMath: false,
  enableFrontmatter: false,
} as const satisfies ParserOptions;

describe("GFM table parser complexity guard", () => {
  it("rejects the public parser explicitly above the column limit", async () => {
    const parser = new RemarkMarkdownParser();
    const markdown = makeTable(257, 1);

    const error = await captureError(parser.parse(markdown, PARSER_OPTIONS));

    expect(isGfmTableParseComplexityError(error)).toBe(true);
    if (!isGfmTableParseComplexityError(error)) {
      throw new Error("Expected GfmTableParseComplexityError");
    }
    expect(error).toMatchObject({
      name: "GfmTableParseComplexityError",
      code: "gfm_table_parse_budget_exceeded",
      stage: "parse",
      retryable: false,
      kind: "columns",
      line: 1,
      observed: 257,
      limit: 256,
    });
  });

  it("keeps converter fallback content and degradation reporting", async () => {
    const markdown = makeTable(257, 1);
    const converter = createConverter();
    const result = await converter.convert(markdown);

    expect(result.blocks).toEqual([{ type: "markdown", text: markdown }]);
    expect(result.degradations).toContainEqual({
      nodeType: "table",
      from: "257 columns",
      to: "markdown",
      reason: "GFM table exceeds parser safety limit of 256 columns; emitted source fallback",
      path: "line[1]",
      details: {
        code: "gfm_table_parse_budget_exceeded",
        stage: "parse",
        retryable: false,
      },
    });

    // Explicitly injecting the public parser goes through the collaborator guard
    // and must preserve the same total-conversion behavior.
    const injected = createConverter({ parser: new RemarkMarkdownParser() });
    expect((await injected.convert(markdown)).blocks).toEqual(result.blocks);

    const [header = "", delimiter = "", body = ""] = markdown.split("\n");
    const nested = `[^wide]: ${header}\n    ${delimiter}\n    ${body}`;
    const nestedResult = await converter.convert(nested);
    expect(nestedResult.degradations).toContainEqual(
      expect.objectContaining({ from: "257 columns", path: "line[1]" }),
    );
  });

  it("bounds aggregate table-cell work without using a clock", async () => {
    const parser = new RemarkMarkdownParser();

    const supported = await parser.parse(makeTable(20, 200), PARSER_OPTIONS);
    expect(supported.children[0]?.type).toBe("table");

    const markdown = makeTable(20, 203);
    const result = await createConverter().convert(markdown);
    expect(result.blocks).toEqual([{ type: "markdown", text: markdown }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "4100 cells",
        to: "markdown",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );

    const oneColumnError = await captureError(
      parser.parse(makeOneColumnTable(4095), PARSER_OPTIONS),
    );
    expect(oneColumnError).toMatchObject({
      name: "GfmTableParseComplexityError",
      kind: "cells",
      observed: 4097,
      limit: 4096,
    });
  });

  it("does not treat wide table syntax inside a code fence as parser work", async () => {
    const parser = new RemarkMarkdownParser();
    const markdown = `\`\`\`text\n${makeTable(257, 1)}\n\`\`\``;

    const root = await parser.parse(markdown, PARSER_OPTIONS);

    expect(root.children[0]?.type).toBe("code");
  });
});

function makeTable(columns: number, dataRows: number): string {
  const row = (value: string): string =>
    `|${Array.from({ length: columns }, () => value).join("|")}|`;
  return [row("h"), row("-"), ...Array.from({ length: dataRows }, () => row("d"))].join("\n");
}

function makeOneColumnTable(dataRows: number): string {
  return ["h", ":-", ...Array.from({ length: dataRows }, () => "d")].join("\n");
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
