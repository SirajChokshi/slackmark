import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";

describe("task-list images in notification text", () => {
  it("keeps direct and reference alt text without Markdown syntax or image URLs", async () => {
    const result = await convert(
      [
        "- [x] Ship ![architecture diagram](https://example.com/architecture.png) with [notes](https://example.com/notes)",
        "- [ ] Review ![release chart][chart] and text",
        "",
        "[chart]: https://example.com/chart.png",
      ].join("\n"),
    );

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: [
          "- [x] Ship ![architecture diagram](https://example.com/architecture.png) with [notes](https://example.com/notes)",
          "- [ ] Review ![release chart](https://example.com/chart.png) and text",
        ].join("\n"),
      },
    ]);
    expect(result.text).toBe(
      "- [x] Ship architecture diagram with notes - [ ] Review release chart and text",
    );
    expect(result.text).not.toContain("![");
    expect(result.text).not.toContain("https://");
    expect(result.degradations).toEqual([
      {
        nodeType: "image",
        from: "https://example.com/architecture.png",
        to: "link",
        reason: "Slack renders images in a markdown block as link text",
        path: "root[0]",
      },
      {
        nodeType: "image",
        from: "https://example.com/chart.png",
        to: "link",
        reason: "Slack renders images in a markdown block as link text",
        path: "root[0]",
      },
    ]);
  });

  it("omits empty alt text without leaking image syntax or URLs", async () => {
    const result = await convert(
      [
        "- [x] Ship ![](https://example.com/decorative.png)",
        "- [ ] Review ![][decoration]",
        "",
        "[decoration]: https://example.com/decoration.png",
      ].join("\n"),
    );

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: [
          "- [x] Ship ![](https://example.com/decorative.png)",
          "- [ ] Review ![](https://example.com/decoration.png)",
        ].join("\n"),
      },
    ]);
    expect(result.text).toBe("- [x] Ship - [ ] Review");
    expect(result.text).not.toContain("![");
    expect(result.text).not.toContain("https://");
    expect(result.degradations).toHaveLength(2);
    expect(result.degradations.every((degradation) => degradation.to === "link")).toBe(true);
  });

  it("leaves ordinary non-task image fallback behavior unchanged", async () => {
    const result = await convert("![ordinary diagram](https://example.com/ordinary-diagram.png)");

    expect(result.blocks).toEqual([
      {
        type: "image",
        image_url: "https://example.com/ordinary-diagram.png",
        alt_text: "ordinary diagram",
        title: undefined,
      },
    ]);
    expect(result.text).toBe("ordinary diagram");
    expect(result.degradations).toEqual([]);
  });
});
