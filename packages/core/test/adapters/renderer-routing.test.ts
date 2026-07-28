import { describe, expect, it } from "vitest";

import { convert, createConverter } from "../../src/index.js";
import {
  CodeCogsRenderer,
  KrokiRenderer,
  MermaidInkRenderer,
  QuickChartRenderer,
} from "../../src/renderers.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import { FakeUploader } from "../fakes/fake-uploader.js";
import { inflateBase64Url } from "../helpers/web-encoding.js";

describe("renderer routing", () => {
  it("keeps native Mermaid charts ahead of configured renderers", async () => {
    const renderer = new FakeImageRenderer();
    const result = await convert('```mermaid\npie\n"A" : 1\n```', {
      renderers: [renderer],
    });

    validateBlocks(result.blocks);
    expect(result.blocks[0]?.type).toBe("data_visualization");
    expect(renderer.calls).toHaveLength(0);
  });

  it("routes display math to CodeCogs", async () => {
    const result = await convert("$$\nE = mc^2\n$$", {
      enableMath: true,
      renderers: [new CodeCogsRenderer()],
    });

    validateBlocks(result.blocks);
    const image = requireUrlImage(result.blocks);
    expect(image.image_url).toContain("latex.codecogs.com/png.image");
    expect(image.alt_text).toBe("display math");
    expect(decodeURIComponent(image.image_url.split("?")[1] ?? "")).toContain("E = mc^2");
  });

  it("routes generic diagram fences to Kroki by language", async () => {
    const source = "digraph G { a -> b }";
    const result = await convert(`\`\`\`dot\n${source}\n\`\`\``, {
      renderers: [new KrokiRenderer()],
    });

    validateBlocks(result.blocks);
    const image = requireUrlImage(result.blocks);
    expect(image.image_url).toContain("/graphviz/png/");
    expect(image.alt_text).toBe("dot diagram");
    expect(await inflateBase64Url(image.image_url.split("/").at(-1) ?? "")).toBe(source);
  });

  it("routes Chart.js fences to QuickChart", async () => {
    const source = '{"type":"bar","data":{"labels":["A"],"datasets":[{"data":[1]}]}}';
    const result = await convert(`\`\`\`chartjs\n${source}\n\`\`\``, {
      renderers: [new QuickChartRenderer()],
    });

    validateBlocks(result.blocks);
    const image = requireUrlImage(result.blocks);
    const url = new URL(image.image_url);
    expect(url.origin).toBe("https://quickchart.io");
    expect(url.searchParams.get("c")).toBe(source);
    expect(image.alt_text).toBe("chartjs diagram");
  });

  it("routes non-native Mermaid through Mermaid Ink", async () => {
    const result = await convert("```mermaid\nflowchart LR\nA-->B\n```", {
      renderers: [new MermaidInkRenderer()],
    });

    validateBlocks(result.blocks);
    expect(requireUrlImage(result.blocks).image_url).toContain("mermaid.ink/img/pako:");
  });

  it("clones renderer defaults so caller mutation cannot change routing", async () => {
    const renderer = new FakeImageRenderer({
      lang: "dot",
      result: {
        kind: "url",
        imageUrl: "https://cdn.example.com/stable.png",
        altText: "stable",
      },
    });
    const renderers = [renderer];
    const converter = createConverter({ renderers });
    renderers.length = 0;

    const result = await converter.convert("```dot\ndigraph { a -> b }\n```");

    expect(requireUrlImage(result.blocks).image_url).toBe("https://cdn.example.com/stable.png");
  });

  it("tries matching renderers in order until one succeeds", async () => {
    const declining = new FakeImageRenderer({ id: "declining", lang: "dot", result: null });
    const succeeding = new FakeImageRenderer({
      id: "succeeding",
      lang: "dot",
      result: {
        kind: "url",
        imageUrl: "https://cdn.example.com/dot.png",
        altText: "dot",
      },
    });
    const result = await convert("```DOT\ndigraph { a -> b }\n```", {
      renderers: [declining, succeeding],
    });

    validateBlocks(result.blocks);
    expect(declining.calls).toHaveLength(1);
    expect(succeeding.calls).toHaveLength(1);
    expect(requireUrlImage(result.blocks).image_url).toBe("https://cdn.example.com/dot.png");
    expect(result.degradations).toEqual([]);
  });

  it("uploads byte images for math through the configured uploader", async () => {
    const renderer = new FakeImageRenderer({
      lang: "math",
      result: {
        kind: "bytes",
        data: pngBytes(),
        mimeType: "image/png",
        filename: "math.png",
        altText: "equation",
      },
    });
    const uploader = new FakeUploader({ fileId: "FMATH123" });
    const converter = createConverter({
      enableMath: true,
      renderers: [renderer],
      uploader,
    });

    const result = await converter.convert("$$\nx^2\n$$");

    validateBlocks(result.blocks);
    expect(uploader.uploads).toHaveLength(1);
    const image = result.blocks[0];
    expect(image?.type).toBe("image");
    if (image?.type === "image") {
      expect(image.slack_file).toEqual({ id: "FMATH123" });
    }
    expect(result.receipts).toHaveLength(1);
  });

  it("keeps renderer capability failures local to their code fence", async () => {
    const renderer = new FakeImageRenderer({
      canRenderError: new Error("capability boom"),
    });
    const result = await convert("# Before\n\n```dot\ndigraph { a -> b }\n```\n\nAfter", {
      renderers: [renderer],
    });

    validateBlocks(result.blocks);
    expect(result.blocks.some((block) => block.type === "header")).toBe(true);
    expect(result.text).toContain("After");
    expect(
      result.degradations.some(
        (item) =>
          item.nodeType === "code" &&
          item.from === "image.canRender" &&
          item.reason === "Renderer capability check failed" &&
          item.details?.code === "renderer_capability_failed" &&
          item.details.rendererId === "fake",
      ),
    ).toBe(true);
    expect(JSON.stringify(result.degradations)).not.toContain("capability boom");
    expect(
      result.blocks.some(
        (block) =>
          block.type === "rich_text" &&
          block.elements.some((element) => element.type === "rich_text_preformatted"),
      ),
    ).toBe(true);
  });

  it("falls back to preformatted content when no renderer supports a code language", async () => {
    const result = await convert("```ts\nconst answer = 42;\n```", {
      renderers: [new KrokiRenderer()],
    });

    validateBlocks(result.blocks);
    expect(result.blocks[0]?.type).toBe("rich_text");
    expect(result.text).toContain("const answer = 42;");
    expect(result.degradations).toHaveLength(0);
  });

  it("passes an internal operation context only to renderer execution", async () => {
    const controller = new AbortController();
    const renderer = new FakeImageRenderer({ lang: "dot" });
    const converter = createConverter({ renderers: [renderer] });

    const startedAt = Date.now();
    await converter.convert("```dot\ndigraph { a -> b }\n```", {
      signal: controller.signal,
      timeoutMs: 10_000,
    });

    expect(renderer.canRenderCalls[0]).toEqual({
      lang: "dot",
      source: "digraph { a -> b }",
      altText: "dot diagram",
    });
    expect(renderer.contexts).toHaveLength(1);
    expect(renderer.contexts[0]?.signal).not.toBe(controller.signal);
    expect(renderer.contexts[0]?.deadlineMs).toBeGreaterThanOrEqual(startedAt + 9_000);
  });
});

function pngBytes(): Uint8Array {
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
}

function requireUrlImage(blocks: Awaited<ReturnType<typeof convert>>["blocks"]): Extract<
  (typeof blocks)[number],
  { readonly type: "image" }
> & {
  readonly image_url: string;
} {
  const image = blocks.find((block) => block.type === "image");
  expect(image?.type).toBe("image");
  if (image?.type !== "image" || image.image_url === undefined) {
    throw new Error("Expected URL image block");
  }
  return image;
}
