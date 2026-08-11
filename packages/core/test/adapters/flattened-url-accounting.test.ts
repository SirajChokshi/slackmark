// Proposed permanent test. Destination: packages/core/test/adapters/flattened-url-accounting.test.ts
// Pairs with patch 02-flattened-url-accounting.patch.
// Found by the grammar fuzz suite's URL-accounting invariant (wrapper matrix,
// no PRNG seed needed — these are the fixed wrappers the invariant walks).
import type { Definition, ImageReference, LinkReference, Root } from "mdast";
import { describe, expect, it } from "vitest";

import { phrasingToMarkdown } from "../../src/adapters/phrasing-to-markdown.js";
import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

const WRAPPERS: ReadonlyArray<{ readonly name: string; readonly wrap: (t: string) => string }> = [
  { name: "table inside a blockquote", wrap: (t) => `> | a |\n> | --- |\n> | ${t} |` },
  { name: "block child of a list item", wrap: (t) => `- item\n\n  > ${t}` },
  { name: "table inside a list item", wrap: (t) => `- item\n\n  | a |\n  | --- |\n  | ${t} |` },
  { name: "list inside a blockquote", wrap: (t) => `> - ${t}` },
  { name: "footnote body", wrap: (t) => `see[^a]\n\n[^a]: ${t}` },
];

function targetFor(kind: "image" | "link", syntax: "inline" | "reference", url: string): string {
  if (syntax === "reference") {
    return kind === "image" ? "![alt][target]" : "[label][target]";
  }
  return kind === "image" ? `![alt](${url})` : `[label](${url})`;
}

describe("flattening never drops a URL silently", () => {
  for (const { name, wrap } of WRAPPERS) {
    for (const kind of ["image", "link"] as const) {
      for (const syntax of ["inline", "reference"] as const) {
        it(`accounts for a flattened ${kind} in a ${name} using ${syntax} syntax`, async () => {
          const url = `https://example.com/${kind}-target.png`;
          const target = targetFor(kind, syntax, url);
          const markdown =
            syntax === "reference" ? `${wrap(target)}\n\n[target]: ${url}` : wrap(target);

          const result = await convert(markdown, { capabilities: "latest" });

          const reached = JSON.stringify(result.blocks).includes(url) || result.text.includes(url);
          const accounted = result.degradations.some(
            (d) => d.nodeType === kind && d.from === url && d.to === "label_only",
          );
          expect(reached || accounted).toBe(true);
        });
      }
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

  it("keeps blockquote URL-loss order, duplicates, and unresolved literals", async () => {
    const linkUrl = "https://example.com/reference-link";
    const imageUrl = "https://example.com/reference-image.png";
    const result = await convert(
      [
        "> | h |",
        "> | --- |",
        "> | [one][ref] ![img][image] [two][ref] [missing][nope] |",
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
            type: "rich_text_quote",
            elements: [{ type: "text", text: "h\none img two [missing][nope]" }],
            border: 0,
          },
        ],
      },
    ]);
    expect(result.degradations).toEqual([
      {
        nodeType: "blockquote",
        from: "table",
        to: "text",
        reason: "Nested block inside blockquote flattened",
        path: "root[0]",
      },
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Block flattened into quote text; URL dropped",
        path: "root[0]",
      },
      {
        nodeType: "image",
        from: imageUrl,
        to: "label_only",
        reason: "Block flattened into quote text; URL dropped",
        path: "root[0]",
      },
      {
        nodeType: "link",
        from: linkUrl,
        to: "label_only",
        reason: "Block flattened into quote text; URL dropped",
        path: "root[0]",
      },
    ]);
  });
});

describe("markdown flattening looks up definitions case-insensitively", () => {
  const url = "https://example.com/mixed-case";
  const definitions = new Map<string, Definition>([
    ["target", { type: "definition", identifier: "target", url, title: null }],
  ]);

  it("resolves a mixed-case link reference to a labelled markdown link", () => {
    const node: LinkReference = {
      type: "linkReference",
      identifier: "Target",
      label: "Target",
      referenceType: "full",
      children: [{ type: "text", value: "label" }],
    };
    expect(phrasingToMarkdown([node], definitions)).toBe(`[label](${url})`);
  });

  it("resolves a mixed-case image reference to a markdown image", () => {
    const node: ImageReference = {
      type: "imageReference",
      identifier: "Target",
      label: "Target",
      referenceType: "full",
      alt: "alt",
    };
    expect(phrasingToMarkdown([node], definitions)).toBe(`![alt](${url})`);
  });

  it("escapes a bang before a mixed-case labelled reference so it is not an image", () => {
    const node: LinkReference = {
      type: "linkReference",
      identifier: "Target",
      label: "Target",
      referenceType: "full",
      children: [{ type: "text", value: "label" }],
    };
    expect(phrasingToMarkdown([{ type: "text", value: "see!" }, node], definitions)).toBe(
      `see\\![label](${url})`,
    );
  });

  it("resolves mixed-case identifiers through convert() markdown table fallback", async () => {
    const linkUrl = "https://example.com/mixed-case";
    const imageUrl = "https://example.com/mixed.png";
    const result = await createConverter({
      parser: new MixedCaseDefinitionParser(linkUrl, imageUrl),
      capabilities: "2025-02",
    }).convert("ignored");
    validateBlocks(result.blocks);
    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: `| h |\n| --- |\n| see\\![label](${linkUrl}) ![alt](${imageUrl}) |`,
      },
    ]);
  });
});

class MixedCaseDefinitionParser implements MarkdownParser {
  private readonly root: Root;

  constructor(linkUrl: string, imageUrl: string) {
    this.root = mixedCaseTableRoot(linkUrl, imageUrl);
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}

function mixedCaseTableRoot(linkUrl: string, imageUrl: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "table",
        children: [
          {
            type: "tableRow",
            children: [{ type: "tableCell", children: [{ type: "text", value: "h" }] }],
          },
          {
            type: "tableRow",
            children: [
              {
                type: "tableCell",
                children: [
                  { type: "text", value: "see!" },
                  {
                    type: "linkReference",
                    identifier: "Target",
                    label: "Target",
                    referenceType: "full",
                    children: [{ type: "text", value: "label" }],
                  },
                  { type: "text", value: " " },
                  {
                    type: "imageReference",
                    identifier: "IMG",
                    label: "IMG",
                    referenceType: "full",
                    alt: "alt",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        type: "definition",
        identifier: "Target",
        label: "Target",
        url: linkUrl,
        title: null,
      },
      {
        type: "definition",
        identifier: "IMG",
        label: "IMG",
        url: imageUrl,
        title: null,
      },
    ],
  };
}
