import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import {
  createConverter,
  type MarkdownParser,
  type ParserOptions,
  RemarkMarkdownParser,
} from "../src/index.js";

const MAX_COLUMNS = 256;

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

  it("checks every active body row at the exact column boundary", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });

    await converter.convert(makeBodyTable([makeRow(2, "d"), makeRow(256, "d")]));
    expect(parser.inputs).toHaveLength(1);

    const markdown = makeBodyTable([makeRow(2, "d"), makeRow(257, "d")]);
    const result = await converter.convert(markdown);
    expect(parser.inputs).toHaveLength(1);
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

  it("keeps aggregate work document-wide at the exact cell boundary", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });

    const allowedBodyRows = splitIntoRows(4092).map((width) => makeRow(width, "d"));
    await converter.convert(makeBodyTable(allowedBodyRows));
    expect(parser.inputs).toHaveLength(1);

    const blockedBodyRows = splitIntoRows(4093).map((width) => makeRow(width, "d"));
    const result = await converter.convert(makeBodyTable(blockedBodyRows));
    expect(parser.inputs).toHaveLength(1);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "4097 cells",
        path: "line[18]",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );

    const firstTable = makeBodyTable(splitIntoRows(2044).map((width) => makeRow(width, "d")));
    const secondAllowedTable = makeBodyTable(
      splitIntoRows(2044).map((width) => makeRow(width, "d")),
    );
    await converter.convert(`${firstTable}\n\n${secondAllowedTable}`);
    expect(parser.inputs).toHaveLength(2);

    const secondBlockedTable = makeBodyTable(
      splitIntoRows(2045).map((width) => makeRow(width, "d")),
    );
    const documentResult = await converter.convert(`${firstTable}\n\n${secondBlockedTable}`);
    expect(parser.inputs).toHaveLength(2);
    expect(documentResult.degradations).toContainEqual(
      expect.objectContaining({
        from: "4097 cells",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });

  it("counts escaped and code-span pipes like GFM in wide body rows", async () => {
    const parser = new RecordingParser();
    const converter = createConverter({ parser });
    const protectedCells = [
      "escaped \\| pipe",
      "`code\\|pipe`",
      ...Array.from({ length: 254 }, () => "d"),
    ];

    await converter.convert(makeBodyTable([makeCellsRow(protectedCells)]));
    expect(parser.inputs).toHaveLength(1);

    const markdown = makeBodyTable([makeCellsRow([...protectedCells, "d"])]);
    const result = await converter.convert(markdown);
    expect(parser.inputs).toHaveLength(1);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "257 columns",
        path: "line[3]",
      }),
    );
  });

  it("preserves GFM parser behavior for ragged and non-table pipe text", async () => {
    const parser = new RemarkMarkdownParser();
    const options = {
      enableMath: false,
      enableInlineMath: false,
      enableFrontmatter: false,
    };
    const tableMarkdown = makeBodyTable([
      "|escaped \\| pipe|`code\\|pipe`|",
      "one cell",
      "|a|b|c|",
      "|a|`b|c`|",
    ]);
    const tree = await parser.parse(tableMarkdown, options);
    const table = tree.children[0];

    expect(table?.type).toBe("table");
    if (table?.type === "table") {
      expect(table.children.map((row) => row.children.length)).toEqual([2, 2, 1, 3, 3]);
    }

    const nonTable = `${makeRow(257, "x")}\nnot a delimiter`;
    const nonTableTree = await parser.parse(nonTable, options);
    expect(nonTableTree.children[0]?.type).toBe("paragraph");

    const mismatchedRows = `${makeRow(257, "h")}\n${makeRow(256, "-")}`;
    const mismatchedTree = await parser.parse(mismatchedRows, options);
    expect(mismatchedTree.children[0]?.type).toBe("paragraph");

    const recordingParser = new RecordingParser();
    const converter = createConverter({ parser: recordingParser });
    await converter.convert(nonTable);
    await converter.convert(mismatchedRows);
    expect(recordingParser.inputs).toEqual([nonTable, mismatchedRows]);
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
  return [
    makeRow(columns, "h"),
    makeRow(columns, "-"),
    ...Array.from({ length: dataRows }, () => makeRow(columns, "d")),
  ].join("\n");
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
