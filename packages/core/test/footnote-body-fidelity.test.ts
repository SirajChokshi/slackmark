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
