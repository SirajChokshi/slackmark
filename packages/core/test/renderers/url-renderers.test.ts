import { describe, expect, it } from "vitest";

import { ConfigurationError } from "../../src/errors.js";
import {
  CodeCogsRenderer,
  KrokiRenderer,
  MermaidInkRenderer,
  QuickChartRenderer,
} from "../../src/renderers.js";
import type { OperationContext, RenderRequest, UrlImage } from "../../src/types.js";
import { inflateBase64Url, noisySource } from "../helpers/web-encoding.js";

const MERMAID_SOURCE = "graph TD\n  A-->B";
const CHART_SOURCE = '{"type":"bar","data":{"labels":["A"],"datasets":[{"data":[1]}]}}';
const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

describe("KrokiRenderer", () => {
  it("round-trips raw source and matches a fixed known-good URL", async () => {
    const renderer = new KrokiRenderer();
    const image = requireUrlImage(
      await renderer.render(request("mermaid", MERMAID_SOURCE), CONTEXT),
    );

    expect(image.imageUrl).toBe("https://kroki.io/mermaid/png/eJxLL0osyFAIceFSUHDU1bVzAgApRgQw");
    expect(await inflateBase64Url(image.imageUrl.split("/").at(-1) ?? "")).toBe(MERMAID_SOURCE);
  });

  it("maps fence aliases and supports mapping overrides", () => {
    const renderer = new KrokiRenderer({
      diagramTypes: { custom: "plantuml" },
    });

    expect(renderer.canRender(request("dot", ""))).toBe(true);
    expect(renderer.canRender(request("vega-lite", ""))).toBe(true);
    expect(renderer.canRender(request("custom", ""))).toBe(true);
    expect(renderer.canRender(request("unknown", ""))).toBe(false);
  });

  it("declines URLs over Slack's image_url limit", async () => {
    const image = await new KrokiRenderer().render(request("mermaid", noisySource()), CONTEXT);
    expect(image).toBeNull();
  });
});

describe("hosted renderer option validation", () => {
  it.each([
    () => new KrokiRenderer(null as never),
    () => new KrokiRenderer(new Date() as never),
    () => new KrokiRenderer({ unknown: true } as never),
    () => new KrokiRenderer({ baseUrl: "http://kroki.invalid" }),
    () => new KrokiRenderer({ baseUrl: null as never }),
    () => new KrokiRenderer({ diagramTypes: null as never }),
    () => new KrokiRenderer({ baseUrl: " https://kroki.invalid " }),
    () => new KrokiRenderer({ diagramTypes: { plantuml: 42 } as never }),
    () => new MermaidInkRenderer({ theme: "unknown" as never }),
    () => new MermaidInkRenderer({ theme: null as never }),
    () => new MermaidInkRenderer({ bgColor: 42 as never }),
    () => new QuickChartRenderer({ width: "500" as never }),
    () => new QuickChartRenderer({ width: null as never }),
    () => new QuickChartRenderer({ backgroundColor: 42 as never }),
    () => new CodeCogsRenderer({ dpi: "200" as never }),
    () => new CodeCogsRenderer({ dpi: null as never }),
  ])("rejects malformed owned options synchronously", (create) => {
    expect(create).toThrow(ConfigurationError);
  });

  it("normalizes throwing option getters to ConfigurationError", () => {
    const options = {
      get baseUrl(): never {
        throw new Error("baseUrl getter");
      },
    };
    expect(() => new KrokiRenderer(options)).toThrow(ConfigurationError);
  });
});

describe("MermaidInkRenderer", () => {
  it("round-trips pako JSON state and matches a fixed known-good URL", async () => {
    const renderer = new MermaidInkRenderer();
    const image = requireUrlImage(
      await renderer.render(request("mermaid", MERMAID_SOURCE), CONTEXT),
    );
    const encoded = image.imageUrl.match(/\/img\/pako:([^?]+)/u)?.[1] ?? "";
    const state: unknown = JSON.parse(await inflateBase64Url(encoded));

    expect(image.imageUrl).toBe(
      "https://mermaid.ink/img/pako:eJyrVkrOT0lVslJKL0osyFAIcYnJU1Bw1NW1c1LSUcpNLcpNzExRsqpWKslIzQUpS0lNSyzNKVGqrQUADc4SgA?type=png&bgColor=!white",
    );
    expect(state).toEqual({
      code: MERMAID_SOURCE,
      mermaid: { theme: "default" },
    });
  });

  it("applies self-hosted URL, theme, and background options", async () => {
    const renderer = new MermaidInkRenderer({
      baseUrl: "https://diagrams.example.test/",
      theme: "dark",
      bgColor: "101010",
    });
    const image = requireUrlImage(
      await renderer.render(request("mermaid", "flowchart LR"), CONTEXT),
    );
    const encoded = image.imageUrl.match(/\/img\/pako:([^?]+)/u)?.[1] ?? "";

    expect(JSON.parse(await inflateBase64Url(encoded))).toEqual({
      code: "flowchart LR",
      mermaid: { theme: "dark" },
    });
    expect(image.imageUrl.endsWith("?type=png&bgColor=101010")).toBe(true);
  });

  it("declines URLs over Slack's image_url limit", async () => {
    const image = await new MermaidInkRenderer().render(request("mermaid", noisySource()), CONTEXT);
    expect(image).toBeNull();
  });
});

describe("CodeCogsRenderer", () => {
  it("round-trips encoded LaTeX and matches a fixed known-good URL", async () => {
    const renderer = new CodeCogsRenderer();
    const image = requireUrlImage(await renderer.render(request("latex", "E = mc^2"), CONTEXT));

    expect(image.imageUrl).toBe(
      "https://latex.codecogs.com/png.image?%5Cdpi%7B200%7D%20E%20%3D%20mc%5E2",
    );
    expect(decodeURIComponent(image.imageUrl.split("?")[1] ?? "")).toBe("\\dpi{200} E = mc^2");
  });

  it("renders math aliases with custom DPI", async () => {
    const renderer = new CodeCogsRenderer({
      baseUrl: "https://math.example.test/",
      dpi: 300,
    });
    const image = requireUrlImage(await renderer.render(request("math", "x+y"), CONTEXT));

    expect(image.imageUrl).toBe("https://math.example.test/png.image?%5Cdpi%7B300%7D%20x%2By");
    expect(renderer.canRender(request("mermaid", ""))).toBe(false);
  });

  it("declines URLs over Slack's image_url limit", async () => {
    const image = await new CodeCogsRenderer().render(request("latex", noisySource()), CONTEXT);
    expect(image).toBeNull();
  });
});

describe("QuickChartRenderer", () => {
  it("round-trips the Chart.js config and matches a fixed full GET URL", async () => {
    const renderer = new QuickChartRenderer();
    const image = requireUrlImage(await renderer.render(request("chart", CHART_SOURCE), CONTEXT));
    const url = new URL(image.imageUrl);

    expect(image.imageUrl).toBe(
      "https://quickchart.io/chart?c=%7B%22type%22%3A%22bar%22%2C%22data%22%3A%7B%22labels%22%3A%5B%22A%22%5D%2C%22datasets%22%3A%5B%7B%22data%22%3A%5B1%5D%7D%5D%7D%7D&width=500&height=300&backgroundColor=white&devicePixelRatio=2&format=png",
    );
    expect(url.pathname).toBe("/chart");
    expect(url.searchParams.get("c")).toBe(CHART_SOURCE);
  });

  it("encodes all image sizing options", async () => {
    const renderer = new QuickChartRenderer({
      baseUrl: "https://charts.example.test/",
      width: 640,
      height: 360,
      backgroundColor: "#101010",
      devicePixelRatio: 1.5,
    });
    const image = requireUrlImage(await renderer.render(request("chartjs", "{}"), CONTEXT));
    const url = new URL(image.imageUrl);

    expect(url.origin).toBe("https://charts.example.test");
    expect(url.pathname).toBe("/chart");
    expect(url.searchParams.get("width")).toBe("640");
    expect(url.searchParams.get("height")).toBe("360");
    expect(url.searchParams.get("backgroundColor")).toBe("#101010");
    expect(url.searchParams.get("devicePixelRatio")).toBe("1.5");
  });

  it("declines URLs over Slack's image_url limit", async () => {
    const image = await new QuickChartRenderer().render(request("chart", noisySource()), CONTEXT);
    expect(image).toBeNull();
  });
});

function request(lang: string, source: string): RenderRequest {
  return {
    lang,
    source,
    altText: `${lang} image`,
  };
}

function requireUrlImage(image: UrlImage | null): UrlImage {
  expect(image).not.toBeNull();
  if (image === null) {
    throw new Error("Expected URL image");
  }
  return image;
}
