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
    const declining = new FakeImageRenderer({ lang: "dot", result: null });
    const succeeding = new FakeImageRenderer({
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
        data: new Uint8Array([137, 80, 78, 71]),
        mimeType: "image/png",
        filename: "math.png",
        altText: "equation",
      },
    });
    const uploader = new FakeUploader("F_MATH");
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
      expect(image.slack_file).toEqual({ id: "F_MATH" });
    }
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
          item.code === "renderer_capability_failed" &&
          item.rendererId === "fake",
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

  it("rejects an aborted conversion without exposing the abort reason", async () => {
    const controller = new AbortController();
    controller.abort("TOP_SECRET_ABORT_REASON");

    const error = await captureError(convert("# aborted", { signal: controller.signal }));

    expect(error).toMatchObject({
      name: "OperationAbortedError",
      code: "operation_aborted",
      stage: "conversion",
      retryable: true,
      message: "Operation aborted",
    });
    expect(String(error)).not.toContain("TOP_SECRET_ABORT_REASON");
  });
});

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

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
