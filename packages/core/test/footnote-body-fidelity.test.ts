import type { FootnoteDefinition } from "mdast";
import { describe, expect, it } from "vitest";

import { blockToPlainText } from "../src/adapters/block-to-plain-text.js";
import { convert } from "../src/index.js";
import { RemarkMarkdownParser } from "../src/parsers/remark-markdown-parser.js";

const REPRESENTATIVE_BODIES = [
  {
    name: "sibling blocks and a quote",
    markdown: "see[^a]\n\n[^a]: first para\n\n    second para\n\n    > quote",
    numbers: { a: 1 },
    bodies: ["first para\nsecond para\nquote"],
    notification: "see[1]\n---\n[1] first para\nsecond para\nquote",
  },
  {
    name: "nested lists and a recursive reference",
    markdown:
      "see[^a]\n\n[^a]: intro\n\n    - one\n      - nested [^b]\n    - two\n\n[^b]: nested note",
    numbers: { a: 1, b: 2 },
    bodies: ["intro\none\nnested [2]\ntwo", "nested note"],
    notification: "see[1]\n---\n[1] intro\none\nnested [2]\ntwo\n[2] nested note",
  },
  {
    name: "a table containing a recursive reference",
    markdown: "see[^a]\n\n[^a]: | A | B |\n    | - | - |\n    | x [^b] | y |\n\n[^b]: table note",
    numbers: { a: 1, b: 2 },
    bodies: ["A | B\nx [2] | y", "table note"],
    notification: "see[1]\n---\n[1] A | B\nx [2] | y\n[2] table note",
  },
  {
    name: "links, images, and code",
    markdown: "see[^a]\n\n[^a]: [label](https://link) ![alt](https://image)\n\n        code",
    numbers: { a: 1 },
    bodies: ["label alt\ncode"],
    notification: "see[1]\n---\n[1] label alt\ncode",
  },
] as const;

const parser = new RemarkMarkdownParser();

describe("footnote bodies", () => {
  it.each(REPRESENTATIVE_BODIES)(
    "keeps $name projection and notification text unchanged",
    async ({ markdown, numbers, bodies, notification }) => {
      const tree = await parser.parse(markdown, {
        enableMath: false,
        enableInlineMath: false,
        enableFrontmatter: false,
      });
      const definitions = tree.children.filter(
        (node): node is FootnoteDefinition => node.type === "footnoteDefinition",
      );
      const referenceText = (identifier: string): string => {
        const n = numbers[identifier as keyof typeof numbers];
        return n === undefined ? `[^${identifier}]` : `[${String(n)}]`;
      };

      expect(
        definitions.map((definition) => blockToPlainText(definition, referenceText).trim()),
      ).toEqual(bodies);

      const result = await convert(markdown);
      const contextBodies = result.blocks
        .filter((block) => block.type === "context")
        .flatMap((block) =>
          block.elements
            .filter((element) => element.type === "mrkdwn")
            .map((element) => element.text.replace(/^\[\d+\] /, "")),
        );
      expect(contextBodies).toEqual(bodies);
      expect(result.text).toBe(notification);
    },
  );

  it("separates sibling blocks instead of running them together", async () => {
    const result = await convert("see[^a]\n\n[^a]: first para\n\n    second para");

    expect(result.text).not.toContain("parasecond");
    expect(result.text).toContain("first para");
    expect(result.text).toContain("second para");
  });

  it("separates a list flattened into a footnote body", async () => {
    const result = await convert("see[^a]\n\n[^a]: intro\n\n    - one\n    - two");

    expect(result.text).not.toContain("introone");
    expect(result.text).not.toContain("onetwo");
  });

  it("accounts for a link URL the context rendering cannot carry", async () => {
    const url = "https://example.com/manual";
    const result = await convert(`see[^a]\n\n[^a]: docs at [the manual](${url})`);

    const reached = JSON.stringify(result.blocks).includes(url);
    const flagged = result.degradations.some((d) => d.from === url && d.to === "label_only");
    expect(reached || flagged).toBe(true);
  });

  it("accounts for an image URL the context rendering cannot carry", async () => {
    const url = "https://example.com/d.png";
    const result = await convert(`see[^a]\n\n[^a]: ![diagram](${url})`);

    const reached = JSON.stringify(result.blocks).includes(url);
    const flagged = result.degradations.some((d) => d.from === url && d.to === "label_only");
    expect(reached || flagged).toBe(true);
  });

  it("does not flag anything for a footnote with no links", async () => {
    const result = await convert("see[^a]\n\n[^a]: plain note");

    expect(result.degradations).toEqual([]);
  });
});
