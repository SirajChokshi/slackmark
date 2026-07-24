import type { ImageRenderer, RenderedImage, RenderRequest } from "../../src/types.js";

export interface FakeImageRendererOptions {
  readonly id?: string;
  readonly output?: "url" | "bytes" | "both";
  readonly lang?: string;
  readonly result?: (RenderedImage & { readonly altText: string }) | null;
  readonly canRenderError?: Error;
  readonly error?: Error;
}

/**
 * Shape-complete ImageRenderer fake for tests.
 */
export class FakeImageRenderer implements ImageRenderer {
  readonly id: string;
  readonly output: "url" | "bytes" | "both";
  readonly lang: string;
  readonly result: (RenderedImage & { readonly altText: string }) | null;
  readonly canRenderError: Error | undefined;
  readonly error: Error | undefined;
  readonly canRenderCalls: RenderRequest[];
  readonly calls: RenderRequest[];

  constructor(options: FakeImageRendererOptions = {}) {
    this.id = options.id ?? "fake";
    this.lang = options.lang ?? "mermaid";
    this.result =
      options.result === undefined
        ? {
            kind: "url",
            imageUrl: "https://example.com/diagram.png",
            altText: "diagram",
          }
        : options.result;
    this.output =
      options.output ?? (this.result !== null && this.result.kind === "bytes" ? "bytes" : "url");
    this.canRenderError = options.canRenderError;
    this.error = options.error;
    this.canRenderCalls = [];
    this.calls = [];
  }

  canRender(req: RenderRequest): boolean {
    this.canRenderCalls.push(req);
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
