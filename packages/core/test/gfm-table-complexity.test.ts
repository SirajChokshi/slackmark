import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import { convert, createConverter, type MarkdownParser, type ParserOptions } from "../src/index.js";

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

  it("preserves over-limit indented table-like text as preformatted code", async () => {
    const source = makeTable(257, 1);
    const markdown = prefixLines(source, "    ");

    const result = await convert(markdown);

    expect(result.blocks).toEqual([
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_preformatted",
            elements: [{ type: "text", text: source }],
            border: 0,
          },
        ],
      },
    ]);
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });

  it.each([
    {
      name: "four-space top-level code",
      markdown: prefixLines(makeTable(257, 1), "    "),
    },
    {
      name: "tab-indented top-level code",
      markdown: prefixLines(makeTable(257, 1), "\t"),
    },
    {
      name: "code continued across a blank line",
      markdown: prefixLines(makeTable(257, 0), "    ") + `\n\n    ${makeRow(257, "d")}`,
    },
    {
      name: "blockquote-contained indented code",
      markdown: prefixLines(makeTable(257, 1), ">     "),
    },
    {
      name: "list-contained indented code",
      markdown: `- item\n\n${prefixLines(makeTable(257, 1), "      ")}`,
    },
    {
      name: "cell-heavy indented code",
      markdown: prefixLines(makeTable(20, 203), "    "),
    },
  ])("parses $name instead of applying the table budget", async ({ markdown }) => {
    const parser = new RecordingParser();
    const result = await createConverter({ parser }).convert(markdown);

    expect(parser.inputs).toEqual([markdown]);
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });

  it.each([
    {
      name: "unindented table",
      markdown: makeTable(257, 1),
    },
    {
      name: "table with GFM's maximum top-level indentation",
      markdown: prefixLines(makeTable(257, 1), "   "),
    },
    {
      name: "blockquote table",
      markdown: prefixLines(makeTable(257, 1), "> "),
    },
    {
      name: "four-column-indented bullet-list table",
      markdown: listTable(makeTable(257, 1), "-   ", "    "),
    },
    {
      name: "five-column-indented table after ordered-list text",
      markdown: `123. item\n\n${prefixLines(makeTable(257, 1), "     ")}`,
    },
    {
      name: "real table after indented code in a mixed document",
      markdown: `${prefixLines(makeTable(257, 1), "    ")}\n\n${makeTable(257, 1)}`,
    },
  ])("still applies the table budget to a $name", async ({ markdown }) => {
    const parser = new RecordingParser();
    const result = await createConverter({ parser }).convert(markdown);

    expect(parser.inputs).toHaveLength(0);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "257 columns",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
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
  return [
    makeRow(columns, "h"),
    makeRow(columns, "-"),
    ...Array.from({ length: dataRows }, () => makeRow(columns, "d")),
  ].join("\n");
}

function makeOneColumnTable(dataRows: number): string {
  return ["h", ":-", ...Array.from({ length: dataRows }, () => "d")].join("\n");
}

function makeRow(columns: number, value: string): string {
  return `|${Array.from({ length: columns }, () => value).join("|")}|`;
}

function prefixLines(markdown: string, prefix: string): string {
  return markdown
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function listTable(markdown: string, marker: string, continuation: string): string {
  const [header = "", ...rest] = markdown.split("\n");
  return [`${marker}${header}`, ...rest.map((line) => `${continuation}${line}`)].join("\n");
}
