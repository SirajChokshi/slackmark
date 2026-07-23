import { describe, expect, it } from "vitest";

import { createNodeConverter } from "../src/index.js";

describe("createNodeConverter", () => {
  it("converts plain Markdown without eager browser startup", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    try {
      const result = await converter.convert("# Hello **Slack**");
      expect(result.blocks.length).toBeGreaterThan(0);
      expect(result.text).toContain("Hello Slack");
    } finally {
      await converter.close();
    }
  });

  it("enables display-math parsing by default and degrades after close", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    await converter.close();

    const result = await converter.convert("$$\nx^2\n$$");

    expect(result.text).toContain("x^2");
    expect(
      result.degradations.some(
        (degradation) =>
          degradation.nodeType === "math" &&
          degradation.reason.includes("Render runtime is closed"),
      ),
    ).toBe(true);
  });

  it("closes idempotently before the browser starts", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    const first = converter.close();
    const second = converter.close();

    expect(second).toBe(first);
    await expect(first).resolves.toBeUndefined();
  });

  it("validates Slack uploader configuration immediately", () => {
    expect(() => createNodeConverter({ slackToken: "" })).toThrow("token must not be empty");
  });
});
