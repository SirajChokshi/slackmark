import type { ImageRenderer, RenderedImage, RenderRequest } from "../../src/types.js";

export interface FakeImageRendererOptions {
  readonly lang?: string;
  readonly result?: (RenderedImage & { readonly altText: string }) | null;
}

/**
 * Shape-complete ImageRenderer fake for tests.
 */
export class FakeImageRenderer implements ImageRenderer {
  readonly lang: string;
  readonly result: (RenderedImage & { readonly altText: string }) | null;
  readonly calls: RenderRequest[];

  constructor(options: FakeImageRendererOptions = {}) {
    this.lang = options.lang ?? "mermaid";
    this.result =
      options.result === undefined
        ? {
            kind: "url",
            imageUrl: "https://example.com/diagram.png",
            altText: "diagram",
          }
        : options.result;
    this.calls = [];
  }

  canRender(req: RenderRequest): boolean {
    return req.lang === this.lang;
  }

  async render(req: RenderRequest): Promise<(RenderedImage & { readonly altText: string }) | null> {
    this.calls.push(req);
    return this.result;
  }
}
