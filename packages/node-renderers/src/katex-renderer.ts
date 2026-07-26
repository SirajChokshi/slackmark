import {
  isOperationError,
  type BytesImage,
  type BytesImageRenderer,
  type OperationContext,
  type RenderRequest,
} from "slackmark";

import {
  isNodeRenderError,
  NodeRenderError,
  NodeRenderErrorCode,
  NodeRenderStage,
} from "./errors.js";
import { assertPngLimits, assertSourceLimit, deterministicPngFilename } from "./image-output.js";
import type { ImageLimits } from "./image-output.js";
import type { KatexAssetLoader } from "./katex-assets.js";
import { assertNodeMethod, invalidNodeOptions, snapshotNodeOptions } from "./node-options.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";

const DEFAULT_MAX_SOURCE_CHARS = 20_000;
const DEFAULT_MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_WIDTH = 4096;
const DEFAULT_MAX_HEIGHT = 4096;
const DEFAULT_MAX_EXPAND = 1000;
const DEFAULT_MAX_SIZE = 50;
const DEFAULT_FONT_SIZE_PX = 20;
const DEFAULT_PADDING_PX = 16;
const DEFAULT_DEVICE_SCALE_FACTOR = 2;
const DEFAULT_BACKGROUND_COLOR = "white";
const DEFAULT_VIEWPORT_WIDTH = 1280;
const DEFAULT_VIEWPORT_HEIGHT = 720;
const KATEX_LANGUAGES: ReadonlySet<string> = new Set(["katex", "latex", "math", "tex"]);
const KATEX_SHELL =
  "<!doctype html><html><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src 'none'; connect-src 'none'; worker-src 'none';\"></head><body><div id=\"math\"></div></body></html>";
const KATEX_LAYOUT_CSS =
  "html,body{margin:0;padding:0}#math{display:inline-block;box-sizing:border-box}.katex-display{margin:0}";

export interface KatexRendererOptions {
  readonly runtime: RenderRuntime;
  readonly assets: KatexAssetLoader;
  readonly backgroundColor?: string | undefined;
  readonly deviceScaleFactor?: number | undefined;
  readonly fontSizePx?: number | undefined;
  readonly paddingPx?: number | undefined;
  readonly maxExpand?: number | undefined;
  readonly maxSize?: number | undefined;
  readonly maxSourceChars?: number | undefined;
  readonly maxOutputBytes?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

/**
 * Renders display TeX with KaTeX, local fonts, and an isolated browser screenshot.
 */
export class KatexRenderer implements BytesImageRenderer {
  readonly id: string;
  readonly output: "bytes";
  private readonly runtime: RenderRuntime;
  private readonly assets: KatexAssetLoader;
  private readonly backgroundColor: string;
  private readonly deviceScaleFactor: number;
  private readonly fontSizePx: number;
  private readonly paddingPx: number;
  private readonly maxExpand: number;
  private readonly maxSize: number;
  private readonly maxSourceChars: number;
  private readonly imageLimits: ImageLimits;
  private readonly optionsFingerprint: string;

  constructor(options: KatexRendererOptions) {
    const validated = snapshotNodeOptions(
      options,
      [
        "runtime",
        "assets",
        "backgroundColor",
        "deviceScaleFactor",
        "fontSizePx",
        "paddingPx",
        "maxExpand",
        "maxSize",
        "maxSourceChars",
        "maxOutputBytes",
        "maxWidth",
        "maxHeight",
      ],
      "KatexRenderer",
    );
    assertNodeMethod(validated.runtime, "run", "RenderRuntime");
    assertNodeMethod(validated.assets, "loadScript", "KatexAssetLoader");
    assertNodeMethod(validated.assets, "loadCss", "KatexAssetLoader");
    this.id = "katex";
    this.output = "bytes";
    this.runtime = validated.runtime;
    this.assets = validated.assets;
    this.backgroundColor = validated.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.deviceScaleFactor = validated.deviceScaleFactor ?? DEFAULT_DEVICE_SCALE_FACTOR;
    this.fontSizePx = validated.fontSizePx ?? DEFAULT_FONT_SIZE_PX;
    this.paddingPx = validated.paddingPx ?? DEFAULT_PADDING_PX;
    this.maxExpand = validated.maxExpand ?? DEFAULT_MAX_EXPAND;
    this.maxSize = validated.maxSize ?? DEFAULT_MAX_SIZE;
    this.maxSourceChars = validated.maxSourceChars ?? DEFAULT_MAX_SOURCE_CHARS;
    this.imageLimits = {
      maxOutputBytes: validated.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
      maxWidth: validated.maxWidth ?? DEFAULT_MAX_WIDTH,
      maxHeight: validated.maxHeight ?? DEFAULT_MAX_HEIGHT,
    };
    this.optionsFingerprint = [
      this.backgroundColor,
      String(this.deviceScaleFactor),
      String(this.fontSizePx),
      String(this.paddingPx),
      String(this.maxExpand),
      String(this.maxSize),
      String(this.maxSourceChars),
      String(this.imageLimits.maxOutputBytes),
      String(this.imageLimits.maxWidth),
      String(this.imageLimits.maxHeight),
    ].join(":");

    validateOptions({
      backgroundColor: this.backgroundColor,
      deviceScaleFactor: this.deviceScaleFactor,
      fontSizePx: this.fontSizePx,
      paddingPx: this.paddingPx,
      maxExpand: this.maxExpand,
      maxSize: this.maxSize,
      maxSourceChars: this.maxSourceChars,
      imageLimits: this.imageLimits,
    });
  }

  canRender(request: RenderRequest): boolean {
    return KATEX_LANGUAGES.has(request.lang.trim().toLowerCase());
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
        const css = await this.assets.loadCss();
        const page = await context.newPage();
        await page.setViewport({
          width: DEFAULT_VIEWPORT_WIDTH,
          height: DEFAULT_VIEWPORT_HEIGHT,
          deviceScaleFactor: this.deviceScaleFactor,
        });
        await page.setContent(KATEX_SHELL, { waitUntil: "domcontentloaded" });
        await page.addStyleTag({ content: `${css}\n${KATEX_LAYOUT_CSS}` });
        await page.addScriptTag({ content: script });
        await page.$eval(
          "body",
          (body, backgroundColor) => {
            body.style.background = backgroundColor;
          },
          this.backgroundColor,
        );
        await page.$eval(
          "#math",
          (container, values) => {
            const browserGlobal = globalThis as typeof globalThis & {
              katex?: {
                renderToString(source: string, options: Readonly<Record<string, unknown>>): string;
              };
            };
            const katex = browserGlobal.katex;
            if (katex === undefined) {
              throw new Error("KaTeX browser harness failed to initialize");
            }
            container.innerHTML = katex.renderToString(values.source, {
              displayMode: true,
              globalGroup: false,
              maxExpand: values.maxExpand,
              maxSize: values.maxSize,
              output: "html",
              strict: "ignore",
              throwOnError: true,
              trust: false,
            });
            container.setAttribute(
              "style",
              `font-size:${String(values.fontSizePx)}px;padding:${String(values.paddingPx)}px`,
            );
          },
          {
            source: request.source,
            maxExpand: this.maxExpand,
            maxSize: this.maxSize,
            fontSizePx: this.fontSizePx,
            paddingPx: this.paddingPx,
          },
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
        });

        const element = await page.$("#math");
        if (element === null) {
          throw new Error("KaTeX screenshot element is missing");
        }
        const box = await element.boundingBox();
        if (box === null) {
          throw new Error("KaTeX screenshot element has no dimensions");
        }
        const pixelWidth = Math.ceil(box.width * this.deviceScaleFactor);
        const pixelHeight = Math.ceil(box.height * this.deviceScaleFactor);
        if (pixelWidth > this.imageLimits.maxWidth || pixelHeight > this.imageLimits.maxHeight) {
          throw new NodeRenderError(
            NodeRenderErrorCode.DimensionLimit,
            `Rendered image exceeds ${String(this.imageLimits.maxWidth)}x${String(this.imageLimits.maxHeight)} pixels`,
            { stage: NodeRenderStage.Layout, retryable: false },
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
        const sanitizedRenderFailure =
          error.code === NodeRenderErrorCode.RenderFailed && error.cause === undefined;
        if (error.code !== NodeRenderErrorCode.RenderFailed || sanitizedRenderFailure) {
          throw error;
        }
      }
      throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "KaTeX rendering failed", {
        stage: "render",
        retryable: false,
      });
    }
    assertPngLimits(data, this.imageLimits);

    return {
      kind: "bytes",
      data,
      mimeType: "image/png",
      filename: deterministicPngFilename("math", request.source, this.optionsFingerprint),
      altText: request.altText,
    };
  }
}

function validateOptions(renderer: {
  readonly backgroundColor: string;
  readonly deviceScaleFactor: number;
  readonly fontSizePx: number;
  readonly paddingPx: number;
  readonly maxExpand: number;
  readonly maxSize: number;
  readonly maxSourceChars: number;
  readonly imageLimits: ImageLimits;
}): void {
  if (typeof renderer.backgroundColor !== "string" || renderer.backgroundColor.length === 0) {
    throw invalidNodeOptions("backgroundColor must be a nonempty string");
  }
  validatePositiveFinite(renderer.deviceScaleFactor, "deviceScaleFactor");
  validatePositiveFinite(renderer.fontSizePx, "fontSizePx");
  validateNonNegativeFinite(renderer.paddingPx, "paddingPx");
  validatePositiveInteger(renderer.maxExpand, "maxExpand");
  validatePositiveFinite(renderer.maxSize, "maxSize");
  validatePositiveInteger(renderer.maxSourceChars, "maxSourceChars");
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

function validateNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw invalidNodeOptions(`${name} must be non-negative`);
  }
}
