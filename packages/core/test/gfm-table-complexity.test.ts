import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  isGfmTableParseComplexityError,
  RemarkMarkdownParser,
  type ParserOptions,
} from "../src/index.js";

const MAX_COLUMNS = 256;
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

  it("checks every active body row at the exact column boundary", async () => {
    const parser = new RemarkMarkdownParser();

    const supported = await parser.parse(
      makeBodyTable([makeRow(2, "d"), makeRow(256, "d")]),
      PARSER_OPTIONS,
    );
    expect(supported.children[0]?.type).toBe("table");

    const markdown = makeBodyTable([makeRow(2, "d"), makeRow(257, "d")]);
    const error = await captureError(parser.parse(markdown, PARSER_OPTIONS));
    expect(error).toMatchObject({
      name: "GfmTableParseComplexityError",
      kind: "columns",
      line: 4,
      observed: 257,
      limit: 256,
    });

    const result = await createConverter().convert(markdown);
    expect(result.blocks).toEqual([{ type: "markdown", text: markdown }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "257 columns",
        to: "markdown",
        path: "line[4]",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });

  it("bounds aggregate table-cell work document-wide without using a clock", async () => {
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

    const firstTable = makeBodyTable(splitIntoRows(2044).map((width) => makeRow(width, "d")));
    const secondAllowedTable = makeBodyTable(
      splitIntoRows(2044).map((width) => makeRow(width, "d")),
    );
    const allowedDocument = await parser.parse(
      `${firstTable}\n\n${secondAllowedTable}`,
      PARSER_OPTIONS,
    );
    expect(allowedDocument.children.filter((node) => node.type === "table")).toHaveLength(2);

    const secondBlockedTable = makeBodyTable(
      splitIntoRows(2045).map((width) => makeRow(width, "d")),
    );
    const documentError = await captureError(
      parser.parse(`${firstTable}\n\n${secondBlockedTable}`, PARSER_OPTIONS),
    );
    expect(documentError).toMatchObject({
      name: "GfmTableParseComplexityError",
      kind: "cells",
      observed: 4097,
      limit: 4096,
    });
  });

  it("counts escaped and code-span pipes like GFM in wide body rows", async () => {
    const parser = new RemarkMarkdownParser();
    const protectedCells = [
      "escaped \\| pipe",
      "`code\\|pipe`",
      ...Array.from({ length: 254 }, () => "d"),
    ];

    const supported = await parser.parse(
      makeBodyTable([makeCellsRow(protectedCells)]),
      PARSER_OPTIONS,
    );
    expect(supported.children[0]?.type).toBe("table");

    const markdown = makeBodyTable([makeCellsRow([...protectedCells, "d"])]);
    const error = await captureError(parser.parse(markdown, PARSER_OPTIONS));
    expect(error).toMatchObject({
      name: "GfmTableParseComplexityError",
      kind: "columns",
      line: 3,
      observed: 257,
      limit: 256,
    });
  });

  it("does not treat wide table syntax inside a code fence as parser work", async () => {
    const parser = new RemarkMarkdownParser();
    const markdown = `\`\`\`text\n${makeTable(257, 1)}\n\`\`\``;

    const root = await parser.parse(markdown, PARSER_OPTIONS);

    expect(root.children[0]?.type).toBe("code");
  });

  it("keeps a wide table inside a quoted fence after a marked blank as code", async () => {
    const parser = new RemarkMarkdownParser();
    const markdown = `> \`\`\`\n>\n${prefixLines(makeTable(257, 1), "> ")}\n> \`\`\``;

    const root = await parser.parse(markdown, PARSER_OPTIONS);
    const quote = root.children[0];
    if (quote?.type !== "blockquote") {
      throw new Error("Expected a blockquote");
    }

    expect(root.children).toHaveLength(1);
    expect(quote.children[0]?.type).toBe("code");
  });

  it("rejects an over-wide table after a quoted fence that does not contain it", async () => {
    const parser = new RemarkMarkdownParser();
    const markdown = `> \`\`\`\n${makeTable(257, 1)}`;

    const error = await captureError(parser.parse(markdown, PARSER_OPTIONS));
    expect(error).toMatchObject({
      name: "GfmTableParseComplexityError",
      kind: "columns",
      line: 2,
      observed: 257,
      limit: 256,
    });

    const result = await createConverter().convert(markdown);
    expect(result.blocks).toEqual([{ type: "markdown", text: markdown }]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "257 columns",
        path: "line[2]",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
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
      name: "wide table inside a quoted fence",
      markdown: `> \`\`\`\n${prefixLines(makeTable(257, 1), "> ")}\n> \`\`\``,
    },
    {
      name: "wide table inside a quoted fence after a marked blank",
      markdown: `> \`\`\`\n>\n${prefixLines(makeTable(257, 1), "> ")}\n> \`\`\``,
    },
    {
      name: "wide table inside a quoted tilde fence after a marked blank",
      markdown: `> ~~~\n> \n${prefixLines(makeTable(257, 1), "> ")}\n> ~~~`,
    },
    {
      name: "wide table inside a 2-deep quoted fence after a marked blank",
      markdown: `>> \`\`\`\n>>\n${prefixLines(makeTable(257, 1), ">> ")}\n>> \`\`\``,
    },
    {
      name: "wide table inside a quoted list fence after a marked continuation blank",
      markdown: `> - \`\`\`\n>   \n${prefixLines(makeTable(257, 1), ">   ")}\n>   \`\`\``,
    },
    {
      name: "wide table inside a tilde fence whose info string contains a backtick",
      markdown: `~~~bad\`info\n${makeTable(257, 1)}\n~~~`,
    },
    {
      name: "wide table inside a list fence",
      markdown: `- \`\`\`\n${prefixLines(makeTable(257, 1), "  ")}\n  \`\`\``,
    },
    {
      name: "unmarked fence after a quoted fence wrapping a table",
      markdown: `> \`\`\`\n\`\`\`\n${makeTable(257, 1)}`,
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
    const result = await createConverter().convert(markdown);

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
    {
      name: "unquoted table after a quoted fence",
      markdown: `> \`\`\`\n${makeTable(257, 1)}`,
    },
    {
      name: "unquoted table after a quoted fence and unmarked blank",
      markdown: `> \`\`\`\n\n${makeTable(257, 1)}`,
    },
    {
      name: "unindented table after a list fence",
      markdown: `- \`\`\`\n${makeTable(257, 1)}`,
    },
    {
      name: "unquoted table after a quoted list fence",
      markdown: `> - \`\`\`\n${makeTable(257, 1)}`,
    },
    {
      name: "unquoted table after a nested list-quote fence close",
      markdown: `- > \`\`\`\n  > \`\`\`\n${makeTable(257, 1)}`,
    },
    {
      name: "unquoted table after a quoted tilde fence",
      markdown: `> ~~~\n${makeTable(257, 1)}`,
    },
    {
      name: "table after a malformed backtick fence opener",
      markdown: `\`\`\`bad\`info\n${makeTable(257, 1)}`,
    },
  ])("still applies the table budget to a $name", async ({ markdown }) => {
    const result = await createConverter().convert(markdown);

    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "257 columns",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });
});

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

function makeBodyTable(bodyRows: ReadonlyArray<string>): string {
  return [makeRow(2, "h"), makeRow(2, "-"), ...bodyRows].join("\n");
}

function makeRow(columns: number, value: string): string {
  return makeCellsRow(Array.from({ length: columns }, () => value));
}

function makeCellsRow(cells: ReadonlyArray<string>): string {
  return `|${cells.join("|")}|`;
}

function splitIntoRows(cells: number): ReadonlyArray<number> {
  const widths: number[] = [];
  let remaining = cells;
  while (remaining > 0) {
    const width = Math.min(MAX_COLUMNS, remaining);
    widths.push(width);
    remaining -= width;
  }
  return widths;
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

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
