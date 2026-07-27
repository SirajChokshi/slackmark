// Proposed permanent test. Destination: packages/core/test/adapters/task-list-url-accounting.test.ts
// Pairs with patch 04-task-list-url-accounting.patch (which depends on patch 02).
// Found by grammar fuzzing, generator seeds 565, 570, 622, 669, 670 (base 0x1).
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

const URL = "https://example.com/manual";

describe("task list items account for inline content they cannot carry", () => {
  it("flags a link dropped by the markdown-block rung", async () => {
    const result = await convert(`- [x] see [the manual](${URL})`, { capabilities: "latest" });

    const reached = JSON.stringify(result.blocks).includes(URL);
    const accounted = result.degradations.some(
      (d) => d.nodeType === "link" && d.from === URL && d.to === "label_only",
    );
    expect(reached || accounted).toBe(true);
  });

  it("flags a link dropped by the unicode-checkbox rung", async () => {
    const result = await convert(`- [x] see [the manual](${URL})`, {
      capabilities: "conservative",
    });

    const reached = JSON.stringify(result.blocks).includes(URL);
    const accounted = result.degradations.some(
      (d) => d.nodeType === "link" && d.from === URL && d.to === "label_only",
    );
    expect(reached || accounted).toBe(true);
  });

  it("flags an image dropped from a task list item", async () => {
    const url = "https://example.com/d.png";
    const result = await convert(`- [ ] ![diagram](${url})`, { capabilities: "latest" });

    const reached = JSON.stringify(result.blocks).includes(url);
    const accounted = result.degradations.some(
      (d) => d.nodeType === "image" && d.from === url && d.to === "label_only",
    );
    expect(reached || accounted).toBe(true);
  });

  it("flags nothing for a plain task list", async () => {
    const result = await convert("- [x] done\n- [ ] todo", { capabilities: "latest" });

    expect(result.degradations).toEqual([]);
  });
});
