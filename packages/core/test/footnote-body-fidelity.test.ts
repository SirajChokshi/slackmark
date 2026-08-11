import { describe, expect, it } from "vitest";

import { convert } from "../src/index.js";

describe("footnote bodies", () => {
  it("separates sibling blocks instead of running them together", async () => {
    const result = await convert("see[^a]\n\n[^a]: first para\n\n    second para");

    expect(result.text).not.toContain("parasecond");
    expect(result.text).toContain("first para");
    expect(result.text).toContain("second para");
  });

  it("separates a list containing a nested footnote reference", async () => {
    const result = await convert(
      "see[^a]\n\n[^a]: intro\n\n    - one [^b]\n    - two\n\n[^b]: nested",
    );

    expect(result.text).toBe("see[1]\n---\n[1] intro\none [2]\ntwo\n[2] nested");
  });

  it("accounts for a link URL the context rendering cannot carry", async () => {
    const url = "https://example.com/manual";
    const result = await convert(`see[^a]\n\n[^a]: docs at [the manual](${url})`);

    expect(result.degradations).toContainEqual({
      nodeType: "link",
      from: url,
      to: "label_only",
      reason: "Footnote body renders as plain context text; URL dropped",
      path: "footnote[1]",
    });
  });

  it("accounts for an image URL the context rendering cannot carry", async () => {
    const url = "https://example.com/d.png";
    const result = await convert(`see[^a]\n\n[^a]: ![diagram](${url})`);

    expect(result.degradations).toContainEqual({
      nodeType: "image",
      from: url,
      to: "label_only",
      reason: "Footnote body renders as plain context text; URL dropped",
      path: "footnote[1]",
    });
  });

  it("keeps table reference-loss order, duplicates, and unresolved literals", async () => {
    const linkUrl = "https://example.com/reference-link";
    const imageUrl = "https://example.com/reference-image.png";
    const result = await convert(
      [
        "see[^a]",
        "",
        "[^a]: | h |",
        "    | --- |",
        "    | [one][ref] ![img][image] [two][ref] [missing][nope] |",
        "",
        `[ref]: ${linkUrl}`,
        `[image]: ${imageUrl}`,
      ].join("\n"),
    );

    expect(result.blocks).toEqual([
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [{ type: "text", text: "see[1]", style: undefined }],
          },
        ],
      },
      { type: "divider" },
      {
        type: "context",
        elements: [{ type: "mrkdwn", text: "[1] h\none img two [missing][nope]" }],
      },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Footnote body renders as plain context text; URL dropped",
        path: "footnote[1]",
      },
      {
        nodeType: "image",
        from: imageUrl,
        to: "label_only",
        reason: "Footnote body renders as plain context text; URL dropped",
        path: "footnote[1]",
      },
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Footnote body renders as plain context text; URL dropped",
        path: "footnote[1]",
      },
    ]);
  });

  it("does not flag anything for a footnote with no links", async () => {
    const result = await convert("see[^a]\n\n[^a]: plain note");

    expect(result.degradations).toEqual([]);
  });

  it("keeps a heading-referenced footnote body after the header marker", async () => {
    const result = await convert("# Title[^a]\n\n[^a]: heading note");

    expect(result.blocks).toEqual(
      expect.arrayContaining([
        {
          type: "header",
          text: { type: "plain_text", text: "Title[1]" },
          level: 1,
        },
      ]),
    );
    expect(result.text).toContain("Title[1]");
    expect(result.text).toContain("heading note");
    expect(result.degradations.filter((d) => d.nodeType === "heading")).toEqual([]);
  });
});
