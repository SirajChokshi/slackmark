// Proposed permanent test. Destination: packages/core/test/adapters/flatten-word-boundaries.test.ts
// Pairs with patch 01-flatten-word-boundaries.patch.
// Found by grammar fuzzing (generator seed 0xdeadbeef, iteration offsets 30 and 58);
// the minimal repros below are hand-reduced from those documents.
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

describe("blocks flattened into a text run keep their word boundaries", () => {
  it("separates table cells flattened into a blockquote", async () => {
    const result = await convert("> | a | b |\n> | - | - |\n> | 1 | 2 |");

    expect(result.text).toContain("a | b");
    expect(result.text).toContain("1 | 2");
    expect(JSON.stringify(result.blocks)).not.toContain("ab12");
    expect(result.degradations.some((d) => d.nodeType === "blockquote")).toBe(true);
  });

  it("separates table cells flattened into a list item", async () => {
    const result = await convert("- item\n\n  | a | b |\n  | - | - |\n  | 1 | 2 |");

    expect(JSON.stringify(result.blocks)).not.toContain("itemab12");
    expect(result.text).toContain("a | b");
  });

  it("separates a list item's own text from a flattened block child", async () => {
    const result = await convert("- item\n\n  > quoted\n");

    expect(JSON.stringify(result.blocks)).not.toContain("itemquoted");
  });

  it("separates nested list items flattened into a blockquote", async () => {
    const result = await convert("> - outer\n>\n>   > - inner1\n>   > - inner2\n");

    expect(JSON.stringify(result.blocks)).not.toContain("inner1inner2");
  });
});
