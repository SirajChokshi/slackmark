import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

function makeTable(rows: number, cols: number): string {
  const header = Array.from({ length: cols }, (_, i) => `h${String(i)}`).join(" | ");
  const sep = Array.from({ length: cols }, () => "---").join(" | ");
  const body = Array.from({ length: rows - 1 }, (_, r) =>
    Array.from({ length: cols }, (_, c) => `${String(r)}:${String(c)}`).join(" | "),
  );
  return `| ${header} |\n| ${sep} |\n${body.map((r) => `| ${r} |`).join("\n")}`;
}

describe("table fallbacks", () => {
  it("uses table block for ≤50 rows", async () => {
    const result = await convert(makeTable(3, 2));
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(true);
  });

  it("uses data_table for >50 rows", async () => {
    const result = await convert(`## People\n\n${makeTable(60, 2)}`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "data_table")).toBe(true);
    expect(result.degradations.some((d) => d.to === "data_table")).toBe(true);
  });

  it("falls back when tableBlock off", async () => {
    const result = await convert(makeTable(3, 2), {
      capabilities: "2025-02",
    });
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(false);
    expect(result.blocks.some((b) => b.type === "markdown" || b.type === "rich_text")).toBe(true);
  });

  it("falls back for >20 columns", async () => {
    const result = await convert(makeTable(3, 21));
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "table")).toBe(false);
    expect(result.degradations.length).toBeGreaterThan(0);
  });

  it("converts raw Slack entity tokens in table cells to rich_text cells", async () => {
    const md = `| Who | When |
| --- | --- |
| <@U12345> | <!here> now |
| plain | 42 |`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    if (table?.type !== "table") throw new Error("expected table");

    const userCell = table.rows[1]?.[0];
    if (userCell?.type !== "rich_text") throw new Error("expected rich_text user cell");
    const userSection = userCell.elements[0];
    if (userSection?.type !== "rich_text_section") throw new Error("expected section");
    expect(userSection.elements).toContainEqual({
      type: "user",
      user_id: "U12345",
      style: undefined,
    });

    const broadcastCell = table.rows[1]?.[1];
    if (broadcastCell?.type !== "rich_text") throw new Error("expected rich_text broadcast cell");
    expect(JSON.stringify(broadcastCell)).toContain('"type":"broadcast"');
    expect(JSON.stringify(table)).not.toContain("<@U12345>");
    expect(JSON.stringify(table)).not.toContain("<!here>");

    // Legacy table posting accepts raw_text, but not raw_number.
    expect(table.rows[2]?.[0]).toEqual({ type: "raw_text", text: "plain" });
    expect(table.rows[2]?.[1]).toEqual({ type: "raw_text", text: "42" });
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "1 numeric-looking table cells",
        to: "raw_text cells",
      }),
    );
  });

  it("converts known emoji shortcodes in table cells", async () => {
    const md = `| Status |
| --- |
| :white_check_mark: done |`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    if (table?.type !== "table") throw new Error("expected table");
    const cell = table.rows[1]?.[0];
    if (cell?.type !== "rich_text") throw new Error("expected rich_text cell");
    expect(JSON.stringify(cell)).toContain('"type":"emoji"');
  });

  it("resolves @mentions in table cells when resolvers are configured", async () => {
    const md = `| Owner |
| --- |
| @alice |`;
    const result = await convert(md, {
      mentionResolvers: { resolveUser: (h) => (h === "alice" ? "U777" : undefined) },
    });
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    if (table?.type !== "table") throw new Error("expected table");
    const cell = table.rows[1]?.[0];
    if (cell?.type !== "rich_text") throw new Error("expected rich_text cell");
    const section = cell.elements[0];
    if (section?.type !== "rich_text_section") throw new Error("expected section");
    expect(section.elements).toContainEqual({ type: "user", user_id: "U777", style: undefined });
  });

  it("keeps data_table header cells raw_text even with entity tokens", async () => {
    const header = "| <@U1> | x |";
    const sep = "| --- | --- |";
    const body = Array.from({ length: 55 }, (_, r) => `| a${String(r)} | <@U2> |`).join("\n");
    const result = await convert(`${header}\n${sep}\n${body}`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "data_table");
    if (table?.type !== "data_table") throw new Error("expected data_table");
    // Slack forbids rich_text in the data_table header row; ID text is the best we can do.
    expect(table.rows[0]?.[0]?.type).toBe("raw_text");
    const dataCell = table.rows[1]?.[1];
    expect(dataCell?.type).toBe("rich_text");
  });

  it("records each URL lost from a data_table raw-text header", async () => {
    const linkUrl = "https://example.test/header";
    const imageUrl = "https://example.test/header.png";
    const header = `| [Owner](${linkUrl}) ![Avatar](${imageUrl}) | x |`;
    const separator = "| --- | --- |";
    const body = Array.from({ length: 55 }, (_, index) => `| row ${String(index)} | ok |`).join(
      "\n",
    );

    const result = await convert(`${header}\n${separator}\n${body}`);

    expect(result.blocks.some((block) => block.type === "data_table")).toBe(true);
    expect(result.blocks).toContainEqual(
      expect.objectContaining({
        type: "image",
        image_url: imageUrl,
      }),
    );
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
      }),
    );
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "image",
        from: imageUrl,
        to: "label_only",
      }),
    );
  });

  it("budgets data_table headers as raw_text, not rich_text JSON", async () => {
    // Emoji-heavy headers inflate rich_text JSON well past raw_text length. Body is sized so
    // the real emission fits the 20k data_table budget, but counting headers via cellToSlack
    // (rich_text) would over-claim and force an ascii fallback.
    const emoji = ":white_check_mark:";
    const cols = 5;
    const headerCell = Array.from({ length: 15 }, () => emoji).join(" ");
    const header = Array.from({ length: cols }, () => headerCell).join(" | ");
    const sep = Array.from({ length: cols }, () => "---").join(" | ");
    const bodyCell = "x".repeat(61);
    const body = Array.from(
      { length: 54 },
      () => `| ${Array.from({ length: cols }, () => bodyCell).join(" | ")} |`,
    ).join("\n");
    const result = await convert(`| ${header} |\n| ${sep} |\n${body}`);
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "data_table")).toBe(true);
    expect(result.blocks.some((b) => b.type === "rich_text")).toBe(false);
  });

  it("keeps numeric-looking header cells as text", async () => {
    const md = `| 2024 | Name |
| --- | --- |
| 100 | Alice |`;
    const result = await convert(md);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    const header = table.rows[0]?.[0];
    expect(header?.type).toBe("raw_text");
    if (header?.type === "raw_text") {
      expect(header.text).toContain("2024");
    }
    const value = table.rows[1]?.[0];
    expect(value).toEqual({ type: "raw_text", text: "100" });
  });

  it("keeps raw_number cells in data_table blocks", async () => {
    const body = Array.from({ length: 55 }, (_, index) => `| ${String(index)} |`).join("\n");
    const result = await convert(`| Value |\n| ---: |\n${body}`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((block) => block.type === "data_table");
    if (table?.type !== "data_table") throw new Error("expected data_table");
    expect(table.rows[1]?.[0]).toEqual({ type: "raw_number", value: 0, text: "0" });
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ to: "raw_text cells" }),
    );
  });

  it("pads rows with fewer cells than the header to the header width", async () => {
    const result = await convert(`| a | b | c |
| --- | --- | --- |
| 1 |
| 2 | 3 |`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    expect(table.rows.map((row) => row.length)).toEqual([3, 3, 3]);
    // Padding cells carry a single space: Slack rejects empty `raw_text` text.
    expect(table.rows[1]).toEqual([
      { type: "raw_text", text: "1" },
      { type: "raw_text", text: " " },
      { type: "raw_text", text: " " },
    ]);
    expect(table.column_settings).toBeUndefined();
    expect(result.degradations.some((d) => d.reason.includes("empty table cell text"))).toBe(true);
  });

  it("emits postable cells and object-only column settings for a mixed table", async () => {
    const markdown = `| Metric | Value | Evidence |
| --- | ---: | --- |
| Attempts | 12 | [Runbook](https://example.com/runbook) |
| Failure rate | 3.14 | [https://example.com/logs](https://example.com/logs) |`;
    const result = await convert(markdown);
    validateBlocks(result.blocks);
    const table = result.blocks.find((block) => block.type === "table");
    if (table?.type !== "table") throw new Error("expected table");

    expect(JSON.parse(JSON.stringify(table))).toEqual({
      type: "table",
      rows: [
        [
          { type: "raw_text", text: "Metric" },
          { type: "raw_text", text: "Value" },
          { type: "raw_text", text: "Evidence" },
        ],
        [
          { type: "raw_text", text: "Attempts" },
          { type: "raw_text", text: "12" },
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "link", url: "https://example.com/runbook", text: "Runbook" }],
              },
            ],
          },
        ],
        [
          { type: "raw_text", text: "Failure rate" },
          { type: "raw_text", text: "3.14" },
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [
                  {
                    type: "link",
                    url: "https://example.com/logs",
                    text: "https://example.com/logs",
                  },
                ],
              },
            ],
          },
        ],
      ],
      column_settings: [{}, { align: "right" }],
    });
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        from: "2 numeric-looking table cells",
        to: "raw_text cells",
      }),
    );
  });

  it("drops cells beyond the header column count with a degradation", async () => {
    const result = await convert(`| only |
| --- |
| 1 | extra | more |`);
    validateBlocks(result.blocks);
    const table = result.blocks.find((b) => b.type === "table");
    expect(table?.type).toBe("table");
    if (table?.type !== "table") return;
    expect(table.rows.map((row) => row.length)).toEqual([1, 1]);
    expect(JSON.stringify(table.rows)).not.toContain("extra");
    expect(
      result.degradations.some(
        (d) => d.nodeType === "table" && d.reason.includes("header column count"),
      ),
    ).toBe(true);
  });

  it("normalizes ragged rows in the markdown fallback too", async () => {
    const result = await convert("| a | b | c |\n| --- | --- | --- |\n| 1 |", {
      capabilities: "2025-02",
    });
    validateBlocks(result.blocks);
    const md = result.blocks.find((b) => b.type === "markdown");
    expect(md?.type).toBe("markdown");
    if (md?.type !== "markdown") return;
    const lines = md.text.split("\n");
    expect(lines.every((line) => line.split("|").length === lines[0]?.split("|").length)).toBe(
      true,
    );
  });

  it("preserves link and image destinations in the Markdown fallback", async () => {
    const linkUrl = "https://example.test/details";
    const imageUrl = "https://example.test/image.png";
    const result = await convert(
      `| Resource |\n| --- |\n| [details](${linkUrl}) ![diagram](${imageUrl}) |`,
      { capabilities: "2025-02" },
    );
    const markdown = result.blocks.find((block) => block.type === "markdown");

    expect(markdown).toMatchObject({
      type: "markdown",
      text: `| Resource |\n| --- |\n| [details](${linkUrl}) ![diagram](${imageUrl}) |`,
    });
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "link", to: "label_only" }),
    );
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "image", to: "label_only" }),
    );
    expect(result.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "image", from: imageUrl, to: "link" }),
    );
  });

  it("hoists public images from native table cells", async () => {
    const imageUrl = "https://example.test/native.png";
    const result = await convert(`| Resource |\n| --- |\n| ![diagram](${imageUrl}) |`);

    expect(result.blocks).toEqual([
      expect.objectContaining({ type: "table" }),
      expect.objectContaining({
        type: "image",
        image_url: imageUrl,
        alt_text: "diagram",
      }),
    ]);
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "image", from: imageUrl }),
    );
  });

  it("keeps destinations readable in the preformatted table fallback", async () => {
    const linkUrl = "https://example.test/details";
    const imageUrl = "https://example.test/image.png";
    const result = await convert(
      `| Resource |\n| --- |\n| [details](${linkUrl}) ![diagram](${imageUrl}) |`,
      {
        capabilities: "2025-02",
        capabilityOverrides: { markdownBlock: false },
      },
    );
    const serialized = JSON.stringify(result.blocks);

    expect(serialized).toContain(linkUrl);
    expect(serialized).toContain(imageUrl);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        from: "markdown",
        to: "ascii_preformatted",
      }),
    );
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "image",
        from: imageUrl,
        to: "text",
      }),
    );
  });
});
