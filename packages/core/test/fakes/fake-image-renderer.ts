import type {
  ImageRenderer,
  ImageRendererOutput,
  OperationContext,
  RenderedImage,
  RenderRequest,
} from "../../src/types.js";

export interface FakeImageRendererOptions {
  readonly id?: string;
  readonly output?: ImageRendererOutput;
  readonly lang?: string;
  readonly result?: RenderedImage | null;
  readonly resultPromise?: Promise<RenderedImage | null>;
  readonly onCanRender?: (request: RenderRequest) => void;
  readonly onRender?: (request: RenderRequest, context: OperationContext) => void;
  readonly capabilityResult?: unknown;
  readonly canRenderError?: Error;
  readonly error?: Error;
}

/**
 * Shape-complete ImageRenderer fake for tests.
 */
export class FakeImageRenderer implements ImageRenderer {
  readonly id: string;
  readonly output: ImageRendererOutput;
  readonly lang: string;
  readonly result: RenderedImage | null;
  readonly resultPromise: Promise<RenderedImage | null> | undefined;
  readonly onCanRender: ((request: RenderRequest) => void) | undefined;
  readonly onRender: ((request: RenderRequest, context: OperationContext) => void) | undefined;
  readonly capabilityResult: unknown;
  readonly canRenderError: Error | undefined;
  readonly error: Error | undefined;
  readonly canRenderCalls: RenderRequest[];
  readonly calls: RenderRequest[];
  readonly contexts: OperationContext[];

  constructor(options: FakeImageRendererOptions = {}) {
    this.id = options.id ?? "fake";
    this.output =
      options.output ??
      (options.result !== undefined && options.result?.kind === "bytes" ? "bytes" : "url");
    this.lang = options.lang ?? "mermaid";
    this.result =
      options.result === undefined
        ? {
            kind: "url",
            imageUrl: "https://example.com/diagram.png",
            altText: "diagram",
          }
        : options.result;
    this.resultPromise = options.resultPromise;
    this.onCanRender = options.onCanRender;
    this.onRender = options.onRender;
    this.capabilityResult = options.capabilityResult;
    this.canRenderError = options.canRenderError;
    this.error = options.error;
    this.canRenderCalls = [];
    this.calls = [];
    this.contexts = [];
  }

  canRender(req: RenderRequest): boolean {
    this.canRenderCalls.push(req);
    this.onCanRender?.(req);
    if (this.canRenderError !== undefined) {
      throw this.canRenderError;
    }
    if (this.capabilityResult !== undefined) {
      return this.capabilityResult as boolean;
    }
    return req.lang === this.lang;
  }

  async render(req: RenderRequest, context: OperationContext): Promise<RenderedImage | null> {
    this.calls.push(req);
    this.contexts.push(context);
    this.onRender?.(req, context);
    if (this.error !== undefined) {
      throw this.error;
    }
    if (this.resultPromise !== undefined) {
      return this.resultPromise;
    }
    return this.result;
  }
}
