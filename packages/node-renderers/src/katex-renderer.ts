import { renderToString } from "katex";
import {
  ConfigurationError,
  type BytesImage,
  type ImageRenderer,
  type RenderRequest,
} from "slackmark";

import { NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import { assertPngLimits, assertSourceLimit, deterministicPngFilename } from "./image-output.js";
import type { ImageLimits } from "./image-output.js";
import type { KatexAssetLoader } from "./katex-assets.js";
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
  '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="math"></div></body></html>';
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
export class KatexRenderer implements ImageRenderer {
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
    this.runtime = options.runtime;
    this.assets = options.assets;
    this.backgroundColor = options.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.deviceScaleFactor = options.deviceScaleFactor ?? DEFAULT_DEVICE_SCALE_FACTOR;
    this.fontSizePx = options.fontSizePx ?? DEFAULT_FONT_SIZE_PX;
    this.paddingPx = options.paddingPx ?? DEFAULT_PADDING_PX;
    this.maxExpand = options.maxExpand ?? DEFAULT_MAX_EXPAND;
    this.maxSize = options.maxSize ?? DEFAULT_MAX_SIZE;
    this.maxSourceChars = options.maxSourceChars ?? DEFAULT_MAX_SOURCE_CHARS;
    this.imageLimits = {
      maxOutputBytes: options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
      maxWidth: options.maxWidth ?? DEFAULT_MAX_WIDTH,
      maxHeight: options.maxHeight ?? DEFAULT_MAX_HEIGHT,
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

  async render(
    request: RenderRequest,
  ): Promise<(BytesImage & { readonly altText: string }) | null> {
    if (!this.canRender(request)) {
      return null;
    }
    assertSourceLimit(request.source, this.maxSourceChars);

    let data: Uint8Array;
    try {
      data = await this.runtime.run(async (context) => {
        const markup = renderKatexMarkup(request.source, this.maxExpand, this.maxSize);
        const css = await this.assets.loadCss();
        const page = await context.newPage();
        await page.setViewport({
          width: DEFAULT_VIEWPORT_WIDTH,
          height: DEFAULT_VIEWPORT_HEIGHT,
          deviceScaleFactor: this.deviceScaleFactor,
        });
        await page.setContent(KATEX_SHELL, { waitUntil: "domcontentloaded" });
        await page.addStyleTag({ content: `${css}\n${KATEX_LAYOUT_CSS}` });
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
            container.innerHTML = values.markup;
            container.setAttribute(
              "style",
              `font-size:${String(values.fontSizePx)}px;padding:${String(values.paddingPx)}px`,
            );
          },
          {
            markup,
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
          );
        }
        return element.screenshot({
          type: "png",
          omitBackground: this.backgroundColor === "transparent",
        });
      });
    } catch (error) {
      if (error instanceof NodeRenderError) {
        if (error.code === NodeRenderErrorCode.BrowserFailed) {
          throw new ConfigurationError(
            "Unable to launch Chromium for math rendering; install Puppeteer's browser or set render.launchOptions.executablePath.",
            { cause: error },
          );
        }
        if (error.code === NodeRenderErrorCode.AssetLoadFailed) {
          throw new ConfigurationError(
            "Unable to load KaTeX CSS and fonts; reinstall katex or provide a working KatexAssetLoader.",
            { cause: error },
          );
        }
        const sanitizedRenderFailure =
          error.code === NodeRenderErrorCode.RenderFailed && error.cause === undefined;
        if (error.code !== NodeRenderErrorCode.RenderFailed || sanitizedRenderFailure) {
          throw error;
        }
      }
      throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "KaTeX browser rendering failed");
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

export function renderKatexMarkup(source: string, maxExpand: number, maxSize: number): string {
  try {
    return renderToString(source, {
      displayMode: true,
      globalGroup: false,
      maxExpand,
      maxSize,
      output: "html",
      strict: "ignore",
      throwOnError: true,
      trust: false,
    });
  } catch {
    throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "KaTeX rejected render source");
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
  if (renderer.backgroundColor.length === 0) {
    throw new RangeError("backgroundColor must not be empty");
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
    throw new RangeError(`${name} must be a positive integer`);
  }
}

function validatePositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be positive`);
  }
}

function validateNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be non-negative`);
  }
}
