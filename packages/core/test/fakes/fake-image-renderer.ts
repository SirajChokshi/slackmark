import type { ImageRenderer, RenderedImage, RenderRequest } from "../../src/types.js";

export interface FakeImageRendererOptions {
  readonly lang?: string;
  readonly result?: (RenderedImage & { readonly altText: string }) | null;
  readonly canRenderError?: Error;
  readonly error?: Error;
}

/**
 * Shape-complete ImageRenderer fake for tests.
 */
export class FakeImageRenderer implements ImageRenderer {
  readonly lang: string;
  readonly result: (RenderedImage & { readonly altText: string }) | null;
  readonly canRenderError: Error | undefined;
  readonly error: Error | undefined;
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
    this.canRenderError = options.canRenderError;
    this.error = options.error;
    this.calls = [];
  }

  canRender(req: RenderRequest): boolean {
    if (this.canRenderError !== undefined) {
      throw this.canRenderError;
    }
    return req.lang === this.lang;
  }

  async render(req: RenderRequest): Promise<(RenderedImage & { readonly altText: string }) | null> {
    this.calls.push(req);
    if (this.error !== undefined) {
      throw this.error;
    }
    return this.result;
  }
}
