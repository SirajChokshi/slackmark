// Proposed permanent test. Destination: packages/core/test/footnote-body-fidelity.test.ts
// Pairs with patch 02-footnote-body-fidelity.patch.
// Found by grammar fuzzing (generator seed 3735928589 = 0xdeadbeef + 30);
// the minimal repros below are hand-reduced from that document.
import { describe, expect, it } from "vitest";

import { convert } from "../src/index.js";

describe("footnote bodies", () => {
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
