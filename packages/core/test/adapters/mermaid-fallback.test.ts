import { describe, expect, it } from "vitest";

import { convert, createConverter } from "../../src/index.js";
import { KrokiRenderer } from "../../src/renderers.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import { FakeUploader } from "../fakes/fake-uploader.js";
import { inflateBase64Url, noisySource } from "../helpers/web-encoding.js";
import { assertJsonWireStable } from "../support/wire-stability.js";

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

  it("emits xychart data_visualization for unquoted categories", async () => {
    const result = await convert(`\`\`\`mermaid
xychart-beta
x-axis [Jan, Feb]
bar [10, 20]
\`\`\``);
    validateBlocks(result.blocks);
    const chart = result.blocks.find((block) => block.type === "data_visualization");
    expect(chart?.type).toBe("data_visualization");
    if (chart?.type !== "data_visualization" || chart.chart.type !== "bar") return;
    expect(chart.chart.axis_config.categories).toEqual(["Jan", "Feb"]);
    expect(result.degradations).toEqual([]);
  });

  it("degrades malformed xychart categories to preformatted source", async () => {
    const result = await convert(`\`\`\`mermaid
xychart-beta
x-axis [Jan,,Feb]
bar [10, 20]
\`\`\``);
    validateBlocks(result.blocks);
    expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
    expect(
      result.blocks.some(
        (block) =>
          block.type === "rich_text" &&
          block.elements.some((element) => element.type === "rich_text_preformatted"),
      ),
    ).toBe(true);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "code.mermaid",
        from: "xychart-beta",
        to: "rich_text_preformatted",
        reason: "No native chart / renderer image; emitting mermaid source",
      }),
    );
  });

  it("keeps trailing-zero and sub-1e-6 mermaid decimals as native charts", async () => {
    const pie = await convert(`\`\`\`mermaid
pie title Tiny
"A" : 1.0
"B" : 0.0000001
\`\`\``);
    validateBlocks(pie.blocks);
    assertJsonWireStable(pie.blocks, pie.text);
    const pieChart = pie.blocks.find((block) => block.type === "data_visualization");
    expect(pieChart?.type).toBe("data_visualization");
    if (pieChart?.type !== "data_visualization" || pieChart.chart.type !== "pie") return;
    expect(pieChart.chart.segments).toEqual([
      { label: "A", value: 1 },
      { label: "B", value: 1e-7 },
    ]);

    const bars = await convert(`\`\`\`mermaid
xychart-beta
x-axis [A, B]
bar [-1, 2.50]
\`\`\``);
    validateBlocks(bars.blocks);
    assertJsonWireStable(bars.blocks, bars.text);
    const barChart = bars.blocks.find((block) => block.type === "data_visualization");
    expect(barChart?.type).toBe("data_visualization");
    if (barChart?.type !== "data_visualization" || barChart.chart.type !== "bar") return;
    expect(barChart.chart.series[0]?.data.map((point) => point.value)).toEqual([-1, 2.5]);
  });

  it.each([
    `pie title Huge\n"A" : ${"9".repeat(309)}`,
    `xychart-beta\nx-axis [A]\nbar [${"9".repeat(309)}]`,
    `xychart-beta\nx-axis [A]\nbar [-0]`,
  ])("degrades non-finite or JSON-mutating chart numbers to wire-stable source", async (source) => {
    const result = await convert(`\`\`\`mermaid\n${source}\n\`\`\``);

    validateBlocks(result.blocks);
    assertJsonWireStable(result.blocks, result.text);
    expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "code.mermaid", to: "rich_text_preformatted" }),
    );
  });

  it.each([
    ["an empty label", '["", Jan]'],
    ["duplicate mixed labels", '[Jan, "Jan"]'],
    ["a post-truncation collision", '[abcdefghijklmnopqrstA, "abcdefghijklmnopqrstB"]'],
    ["a grapheme-safe truncation collision", '["xxxxxxxxx👨‍👩‍👧‍👦A", "xxxxxxxxx👨‍👩‍👧‍👦B"]'],
  ])("degrades xychart categories with %s to readable source", async (_case, xAxis) => {
    const source = `xychart-beta
x-axis ${xAxis}
bar [10, 20]`;
    const result = await convert(`\`\`\`mermaid
${source}
\`\`\``);

    validateBlocks(result.blocks);
    expect(result.blocks.some((block) => block.type === "data_visualization")).toBe(false);
    expect(result.blocks).toContainEqual({
      type: "rich_text",
      elements: [
        {
          type: "rich_text_preformatted",
          elements: [{ type: "text", text: source }],
          border: 0,
          language: "mermaid",
        },
      ],
    });
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "code.mermaid",
        from: "xychart-beta",
        to: "rich_text_preformatted",
        reason: expect.stringMatching(/categories must be (?:non-empty|unique) after truncation/),
      }),
    );
  });

  it("preserves distinct mixed categories at and near the Slack label limit", async () => {
    const result = await convert(`\`\`\`mermaid
xychart-beta
x-axis [abcdefghijklmnopqrst, "xxxxxxxxx👨‍👩‍👧‍👦", abcdefghijklmnopqrstu]
bar [10, 20, 30]
\`\`\``);

    validateBlocks(result.blocks);
    const chart = result.blocks.find((block) => block.type === "data_visualization");
    expect(chart?.type).toBe("data_visualization");
    if (chart?.type !== "data_visualization" || chart.chart.type !== "bar") return;
    expect(chart.chart.axis_config.categories).toEqual([
      "abcdefghijklmnopqrst",
      "xxxxxxxxx👨‍👩‍👧‍👦",
      "abcdefghijklmnopqrs…",
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "code.mermaid.xychart",
        from: "abcdefghijklmnopqrstu",
        to: "abcdefghijklmnopqrs…",
        reason: "Category label truncated to 20 chars",
      }),
    );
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

  it("wires a concrete Kroki renderer through convert", async () => {
    const source = "flowchart TD\n  A-->B";
    const result = await convert(`\`\`\`mermaid\n${source}\n\`\`\``, {
      capabilities: "conservative",
      renderers: [new KrokiRenderer()],
    });

    validateBlocks(result.blocks);
    const image = result.blocks.find((block) => block.type === "image");
    expect(image?.type).toBe("image");
    if (image?.type !== "image" || image.image_url === undefined) {
      throw new Error("Expected Kroki image_url block");
    }
    const encoded = image.image_url.split("/").at(-1) ?? "";
    expect(await inflateBase64Url(encoded)).toBe(source);
  });

  it("falls back with a degradation when a concrete renderer declines", async () => {
    const result = await convert(`\`\`\`mermaid\n${noisySource()}\n\`\`\``, {
      capabilities: "conservative",
      renderers: [new KrokiRenderer()],
    });

    validateBlocks(result.blocks);
    expect(result.blocks.some((block) => block.type === "image")).toBe(false);
    expect(
      result.degradations.some(
        (degradation) =>
          degradation.nodeType === "code.mermaid" && degradation.to === "rich_text_preformatted",
      ),
    ).toBe(true);
  });

  it("degrades to preformatted when the renderer throws, keeping the rest of the document", async () => {
    const renderer = new FakeImageRenderer({ error: new Error("renderer boom") });
    const converter = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
    });
    const result = await converter.convert(
      "# Title\n\nBefore text.\n\n```mermaid\nflowchart TD\nA-->B\n```\n\nAfter text.",
    );
    validateBlocks(result.blocks);
    // The failure stays scoped to the mermaid fence: surrounding blocks survive.
    expect(result.blocks.some((b) => b.type === "header")).toBe(true);
    expect(result.blocks.length).toBeGreaterThanOrEqual(3);
    const rich = result.blocks.find(
      (b) => b.type === "rich_text" && b.elements[0]?.type === "rich_text_preformatted",
    );
    expect(rich).toBeDefined();
    expect(
      result.degradations.some(
        (d) =>
          d.from === "image.render" &&
          d.reason === "Renderer failed" &&
          d.details?.code === "renderer_failed",
      ),
    ).toBe(true);
    expect(JSON.stringify(result.degradations)).not.toContain("renderer boom");
  });

  it("degrades to preformatted when the uploader throws, keeping the rest of the document", async () => {
    const renderer = new FakeImageRenderer({
      result: {
        kind: "bytes",
        data: pngBytes(),
        mimeType: "image/png",
        filename: "d.png",
        altText: "d",
      },
    });
    const uploader = new FakeUploader({
      fileId: "F1",
      error: new Error("slack 500"),
    });
    const converter = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
      uploader,
    });
    const result = await converter.convert(
      "# Title\n\nBefore text.\n\n```mermaid\nflowchart TD\nA-->B\n```\n\nAfter text.",
    );
    validateBlocks(result.blocks);
    expect(uploader.uploads.length).toBe(1);
    expect(result.blocks.some((b) => b.type === "header")).toBe(true);
    expect(result.blocks.some((b) => b.type === "image")).toBe(false);
    const rich = result.blocks.find(
      (b) => b.type === "rich_text" && b.elements[0]?.type === "rich_text_preformatted",
    );
    expect(rich).toBeDefined();
    expect(
      result.degradations.some(
        (d) =>
          d.from === "image.bytes" &&
          d.reason === "Image upload failed" &&
          d.details?.code === "upload_failed",
      ),
    ).toBe(true);
    expect(JSON.stringify(result.degradations)).not.toContain("slack 500");
  });

  it("throws without an uploader and uploads when one is configured", async () => {
    const renderer = new FakeImageRenderer({
      result: {
        kind: "bytes",
        data: pngBytes(),
        mimeType: "image/png",
        filename: "d.png",
        altText: "d",
      },
    });
    const without = createConverter({
      capabilities: "conservative",
      renderers: [renderer],
    });
    await expect(without.convert("```mermaid\nflowchart TD\nA-->B\n```")).rejects.toMatchObject({
      code: "bytes_uploader_missing",
    });

    const uploader = new FakeUploader({ fileId: "F999" });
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

function pngBytes(): Uint8Array {
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
}
