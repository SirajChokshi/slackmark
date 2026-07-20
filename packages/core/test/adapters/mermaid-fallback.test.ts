import { describe, expect, it } from "vitest";

import { convert, createConverter } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import { FakeUploader } from "../fakes/fake-uploader.js";

describe("mermaid fallbacks", () => {
  it("emits pie data_visualization", async () => {
    const result = await convert(`\`\`\`mermaid
pie title Candy
"Kit Kat" : 45
"Twix" : 28
\`\`\``);
    validateBlocks(result.blocks);
    const chart = result.blocks.find((b) => b.type === "data_visualization");
    expect(chart?.type).toBe("data_visualization");
    if (chart?.type !== "data_visualization") return;
    expect(chart.title).toBe("Candy");
    expect(chart.chart.type).toBe("pie");
  });

  it("falls back to preformatted when dataVisualization off", async () => {
    const result = await convert(
      `\`\`\`mermaid
pie
"A" : 1
\`\`\``,
      { capabilities: "conservative" },
    );
    validateBlocks(result.blocks);
    expect(result.blocks.some((b) => b.type === "data_visualization")).toBe(false);
    expect(result.degradations.some((d) => d.to.includes("preformatted"))).toBe(true);
  });

  it("uses injected url renderer", async () => {
    const renderer = new FakeImageRenderer({
      result: {
        kind: "url",
        imageUrl: "https://cdn.example.com/m.png",
        altText: "m",
      },
    });
    const converter = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
    });
    const result = await converter.convert(`\`\`\`mermaid
flowchart TD
  A-->B
\`\`\``);
    validateBlocks(result.blocks);
    expect(renderer.calls.length).toBe(1);
    expect(result.blocks.some((b) => b.type === "image")).toBe(true);
  });

  it("requires uploader for bytes renderer", async () => {
    const renderer = new FakeImageRenderer({
      result: {
        kind: "bytes",
        data: new Uint8Array([1, 2, 3]),
        mimeType: "image/png",
        filename: "d.png",
        altText: "d",
      },
    });
    const without = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
    });
    const missing = await without.convert("```mermaid\nflowchart TD\nA-->B\n```");
    expect(missing.degradations.some((d) => d.reason.includes("uploader"))).toBe(true);

    const uploader = new FakeUploader("F999");
    const withUp = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
      uploader,
    });
    const ok = await withUp.convert("```mermaid\nflowchart TD\nA-->B\n```");
    validateBlocks(ok.blocks);
    expect(uploader.uploads.length).toBe(1);
    const img = ok.blocks.find((b) => b.type === "image");
    expect(img?.type).toBe("image");
    if (img?.type === "image") {
      expect(img.slack_file).toEqual({ id: "F999" });
    }
  });
});
