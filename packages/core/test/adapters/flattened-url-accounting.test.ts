// Proposed permanent test. Destination: packages/core/test/adapters/flattened-url-accounting.test.ts
// Pairs with patch 02-flattened-url-accounting.patch.
// Found by the grammar fuzz suite's URL-accounting invariant (wrapper matrix,
// no PRNG seed needed — these are the fixed wrappers the invariant walks).
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

const WRAPPERS: ReadonlyArray<{ readonly name: string; readonly wrap: (t: string) => string }> = [
  { name: "table inside a blockquote", wrap: (t) => `> | a |\n> | --- |\n> | ${t} |` },
  { name: "block child of a list item", wrap: (t) => `- item\n\n  > ${t}` },
  { name: "table inside a list item", wrap: (t) => `- item\n\n  | a |\n  | --- |\n  | ${t} |` },
  { name: "list inside a blockquote", wrap: (t) => `> - ${t}` },
  { name: "footnote body", wrap: (t) => `see[^a]\n\n[^a]: ${t}` },
];

describe("flattening never drops a URL silently", () => {
  for (const { name, wrap } of WRAPPERS) {
    for (const kind of ["image", "link"] as const) {
      it(`accounts for a flattened ${kind} in a ${name}`, async () => {
        const url = `https://example.com/${kind}-target.png`;
        const target = kind === "image" ? `![alt](${url})` : `[label](${url})`;

        const result = await convert(wrap(target), { capabilities: "latest" });

        const reached = JSON.stringify(result.blocks).includes(url) || result.text.includes(url);
        const accounted = result.degradations.some(
          (d) => d.nodeType === kind && d.from === url && d.to === "label_only",
        );
        expect(reached || accounted).toBe(true);
      });
    }
  }

  it("emits no URL degradation when the link survives", async () => {
    const result = await convert("[label](https://example.com/kept)");

    expect(result.degradations).toEqual([]);
    expect(JSON.stringify(result.blocks)).toContain("https://example.com/kept");
  });

  it("accounts for reference URLs in a table flattened into a list item", async () => {
    const linkUrl = "https://example.com/reference-link";
    const imageUrl = "https://example.com/reference-image.png";
    const result = await convert(
      [
        "- item",
        "",
        "  | h |",
        "  | --- |",
        "  | [label][link] ![alt][image] |",
        "",
        `[link]: ${linkUrl}`,
        `[image]: ${imageUrl}`,
      ].join("\n"),
    );

    expect(result.blocks).toEqual([
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_list",
            style: "bullet",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "item\nh\nlabel alt" }],
              },
            ],
            indent: 0,
            offset: undefined,
          },
        ],
      },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "listItem",
        from: "table",
        to: "text",
        reason: "Block child of list item flattened into text",
        path: "root[0]",
      },
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Block flattened into list item text; URL dropped",
        path: "root[0]",
      },
      {
        nodeType: "image",
        from: imageUrl,
        to: "label_only",
        reason: "Block flattened into list item text; URL dropped",
        path: "root[0]",
      },
    ]);
  });
});
