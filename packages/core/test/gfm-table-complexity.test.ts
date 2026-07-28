import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import { createConverter, type MarkdownParser, type ParserOptions } from "../src/index.js";

describe("GFM table parser complexity guard", () => {
  it("bypasses parsing above the column limit and preserves the source", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });
    const markdown = makeTable(257, 1);

    const result = await converter.convert(markdown);

    expect(parser.inputs).toHaveLength(0);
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

    const [header = "", delimiter = "", body = ""] = markdown.split("\n");
    const nested = `[^wide]: ${header}\n    ${delimiter}\n    ${body}`;
    const nestedResult = await converter.convert(nested);
    expect(parser.inputs).toHaveLength(0);
    expect(nestedResult.degradations).toContainEqual(
      expect.objectContaining({ from: "257 columns", path: "line[1]" }),
    );
  });

  it("bounds aggregate table-cell work without using a clock", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });

    await converter.convert(makeTable(20, 200));
    expect(parser.inputs).toHaveLength(1);

    const markdown = makeTable(20, 203);
    const result = await converter.convert(markdown);
    expect(parser.inputs).toHaveLength(1);
    expect(result.blocks).toEqual([{ type: "markdown", text: markdown }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "4100 cells",
        to: "markdown",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );

    const oneColumnResult = await converter.convert(makeOneColumnTable(4095));
    expect(parser.inputs).toHaveLength(1);
    expect(oneColumnResult.degradations).toContainEqual(
      expect.objectContaining({
        from: "4097 cells",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });

  it("does not treat wide table syntax inside a code fence as parser work", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });
    const markdown = `\`\`\`text\n${makeTable(257, 1)}\n\`\`\``;

    await converter.convert(markdown);

    expect(parser.inputs).toHaveLength(1);
  });
});

class RecordingParser implements MarkdownParser {
  readonly inputs: string[];

  constructor() {
    this.inputs = [];
  }

  parse(markdown: string, _options: ParserOptions): Promise<Root> {
    this.inputs.push(markdown);
    return Promise.resolve({
      type: "root",
      children: [{ type: "paragraph", children: [{ type: "text", value: "parsed" }] }],
    });
  }
}

function makeTable(columns: number, dataRows: number): string {
  const row = (value: string): string =>
    `|${Array.from({ length: columns }, () => value).join("|")}|`;
  return [row("h"), row("-"), ...Array.from({ length: dataRows }, () => row("d"))].join("\n");
}

function makeOneColumnTable(dataRows: number): string {
  return ["h", ":-", ...Array.from({ length: dataRows }, () => "d")].join("\n");
}
