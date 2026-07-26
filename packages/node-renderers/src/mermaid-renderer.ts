import type { HTTPRequest } from "puppeteer";
import {
  isOperationError,
  type BytesImage,
  type BytesImageRenderer,
  type OperationContext,
  type RenderRequest,
} from "slackmark";

import { isNodeRenderError, NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import { assertPngLimits, assertSourceLimit, deterministicPngFilename } from "./image-output.js";
import type { ImageLimits } from "./image-output.js";
import type { MermaidAssetLoader } from "./mermaid-assets.js";
import { assertNodeMethod, invalidNodeOptions, snapshotNodeOptions } from "./node-options.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";

const DEFAULT_MAX_SOURCE_CHARS = 50_000;
const DEFAULT_MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_WIDTH = 4096;
const DEFAULT_MAX_HEIGHT = 4096;
const DEFAULT_MAX_EDGES = 500;
const DEFAULT_DEVICE_SCALE_FACTOR = 2;
const DEFAULT_BACKGROUND_COLOR = "white";
const DEFAULT_VIEWPORT_WIDTH = 1280;
const DEFAULT_VIEWPORT_HEIGHT = 720;
const MERMAID_SHELL =
  "<!doctype html><html><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; worker-src 'none'; object-src 'none'; frame-src 'none';\"></head><body><div id=\"diagram\"></div></body></html>";
const SECURE_MERMAID_KEYS = [
  "secure",
  "securityLevel",
  "startOnLoad",
  "maxTextSize",
  "suppressErrorRendering",
  "maxEdges",
  "deterministicIds",
  "deterministicIDSeed",
  "layout",
];

export type MermaidTheme = "base" | "dark" | "default" | "forest" | "neutral";
const MERMAID_THEMES: ReadonlySet<string> = new Set([
  "base",
  "dark",
  "default",
  "forest",
  "neutral",
]);

export interface MermaidRendererOptions {
  readonly runtime: RenderRuntime;
  readonly assets: MermaidAssetLoader;
  readonly theme?: MermaidTheme | undefined;
  readonly backgroundColor?: string | undefined;
  readonly deviceScaleFactor?: number | undefined;
  readonly maxSourceChars?: number | undefined;
  readonly maxEdges?: number | undefined;
  readonly maxOutputBytes?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

export class MermaidRenderer implements BytesImageRenderer {
  readonly id: string;
  readonly output: "bytes";
  private readonly runtime: RenderRuntime;
  private readonly assets: MermaidAssetLoader;
  private readonly theme: MermaidTheme;
  private readonly backgroundColor: string;
  private readonly deviceScaleFactor: number;
  private readonly maxSourceChars: number;
  private readonly maxEdges: number;
  private readonly imageLimits: ImageLimits;
  private readonly optionsFingerprint: string;

  constructor(options: MermaidRendererOptions) {
    const validated = snapshotNodeOptions(
      options,
      [
        "runtime",
        "assets",
        "theme",
        "backgroundColor",
        "deviceScaleFactor",
        "maxSourceChars",
        "maxEdges",
        "maxOutputBytes",
        "maxWidth",
        "maxHeight",
      ],
      "MermaidRenderer",
    );
    assertNodeMethod(validated.runtime, "run", "RenderRuntime");
    assertNodeMethod(validated.assets, "loadScript", "MermaidAssetLoader");
    this.id = "mermaid";
    this.output = "bytes";
    this.runtime = validated.runtime;
    this.assets = validated.assets;
    this.theme = validated.theme ?? "default";
    this.backgroundColor = validated.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.deviceScaleFactor = validated.deviceScaleFactor ?? DEFAULT_DEVICE_SCALE_FACTOR;
    this.maxSourceChars = validated.maxSourceChars ?? DEFAULT_MAX_SOURCE_CHARS;
    this.maxEdges = validated.maxEdges ?? DEFAULT_MAX_EDGES;
    this.imageLimits = {
      maxOutputBytes: validated.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
      maxWidth: validated.maxWidth ?? DEFAULT_MAX_WIDTH,
      maxHeight: validated.maxHeight ?? DEFAULT_MAX_HEIGHT,
    };
    this.optionsFingerprint = [
      this.theme,
      this.backgroundColor,
      String(this.deviceScaleFactor),
      String(this.maxSourceChars),
      String(this.maxEdges),
      String(this.imageLimits.maxOutputBytes),
      String(this.imageLimits.maxWidth),
      String(this.imageLimits.maxHeight),
    ].join(":");
    validateOptions({
      theme: this.theme,
      backgroundColor: this.backgroundColor,
      deviceScaleFactor: this.deviceScaleFactor,
      maxSourceChars: this.maxSourceChars,
      maxEdges: this.maxEdges,
      imageLimits: this.imageLimits,
    });
  }

  canRender(request: RenderRequest): boolean {
    return request.lang.trim().toLowerCase() === "mermaid";
  }

  async render(request: RenderRequest, context: OperationContext): Promise<BytesImage | null> {
    if (!this.canRender(request)) {
      return null;
    }
    assertSourceLimit(request.source, this.maxSourceChars);

    let data: Uint8Array;
    try {
      data = await this.runtime.run(async (context) => {
        const script = await this.assets.loadScript();
        const page = await context.newPage();
        await page.setRequestInterception(true);
        page.on("request", blockRequest);
        await page.setViewport({
          width: DEFAULT_VIEWPORT_WIDTH,
          height: DEFAULT_VIEWPORT_HEIGHT,
          deviceScaleFactor: this.deviceScaleFactor,
        });
        await page.setContent(MERMAID_SHELL, { waitUntil: "domcontentloaded" });
        await page.addScriptTag({ content: script });
        await page.evaluate(
          async (input) => {
            const browserGlobal = globalThis as typeof globalThis & {
              mermaid?: {
                initialize(config: Readonly<Record<string, unknown>>): void;
                parse(source: string, options: { suppressErrors: boolean }): Promise<unknown>;
                render(
                  id: string,
                  source: string,
                  container: Element,
                ): Promise<{ readonly svg: string }>;
              };
            };
            const mermaid = browserGlobal.mermaid;
            const container = document.querySelector("#diagram");
            if (mermaid === undefined || container === null) {
              throw new Error("Mermaid browser harness failed to initialize");
            }
            mermaid.initialize({
              deterministicIds: true,
              deterministicIDSeed: "slackmark-node",
              layout: "dagre",
              logLevel: "fatal",
              maxEdges: input.maxEdges,
              maxTextSize: input.maxSourceChars,
              secure: input.secureKeys,
              securityLevel: "strict",
              startOnLoad: false,
              suppressErrorRendering: true,
              theme: input.theme,
            });
            await mermaid.parse(input.source, { suppressErrors: false });
            const rendered = await mermaid.render("slackmark-diagram", input.source, container);
            container.innerHTML = rendered.svg;
            document.body.style.background = input.backgroundColor;
          },
          {
            source: request.source,
            theme: this.theme,
            backgroundColor: this.backgroundColor,
            maxSourceChars: this.maxSourceChars,
            maxEdges: this.maxEdges,
            secureKeys: SECURE_MERMAID_KEYS,
          },
        );
        const element = await page.$("#diagram svg");
        if (element === null) {
          throw new Error("Mermaid produced no SVG");
        }
        const box = await element.boundingBox();
        if (box === null) {
          throw new Error("Mermaid SVG has no dimensions");
        }
        const pixelWidth = Math.ceil(box.width * this.deviceScaleFactor);
        const pixelHeight = Math.ceil(box.height * this.deviceScaleFactor);
        if (pixelWidth > this.imageLimits.maxWidth || pixelHeight > this.imageLimits.maxHeight) {
          throw new NodeRenderError(
            NodeRenderErrorCode.DimensionLimit,
            "Rendered Mermaid image exceeds configured dimensions",
            { stage: "layout", retryable: false },
          );
        }
        return element.screenshot({
          type: "png",
          omitBackground: this.backgroundColor === "transparent",
        });
      }, context);
    } catch (error) {
      if (isOperationError(error)) {
        throw error;
      }
      if (isNodeRenderError(error)) {
        if (error.code !== NodeRenderErrorCode.RenderFailed) {
          throw error;
        }
      }
      throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "Mermaid rendering failed", {
        stage: "render",
        retryable: false,
      });
    }
    assertPngLimits(data, this.imageLimits);
    return {
      kind: "bytes",
      data,
      mimeType: "image/png",
      filename: deterministicPngFilename("mermaid", request.source, this.optionsFingerprint),
      altText: request.altText,
    };
  }
}

function blockRequest(request: HTTPRequest): void {
  void request.abort("blockedbyclient");
}

function validateOptions(renderer: {
  readonly theme: MermaidTheme;
  readonly backgroundColor: string;
  readonly deviceScaleFactor: number;
  readonly maxSourceChars: number;
  readonly maxEdges: number;
  readonly imageLimits: ImageLimits;
}): void {
  if (typeof renderer.theme !== "string" || !MERMAID_THEMES.has(renderer.theme)) {
    throw invalidNodeOptions("theme must be base, dark, default, forest, or neutral");
  }
  if (typeof renderer.backgroundColor !== "string" || renderer.backgroundColor.length === 0) {
    throw invalidNodeOptions("backgroundColor must be a nonempty string");
  }
  validatePositiveFinite(renderer.deviceScaleFactor, "deviceScaleFactor");
  validatePositiveInteger(renderer.maxSourceChars, "maxSourceChars");
  validatePositiveInteger(renderer.maxEdges, "maxEdges");
  validatePositiveInteger(renderer.imageLimits.maxOutputBytes, "maxOutputBytes");
  validatePositiveInteger(renderer.imageLimits.maxWidth, "maxWidth");
  validatePositiveInteger(renderer.imageLimits.maxHeight, "maxHeight");
}

function validatePositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw invalidNodeOptions(`${name} must be a positive integer`);
  }
}

function validatePositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw invalidNodeOptions(`${name} must be positive`);
  }
}
