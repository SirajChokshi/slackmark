import { renderMermaid } from "@mermaid-js/mermaid-cli";
import {
  ConfigurationError,
  type BytesImage,
  type ImageRenderer,
  type RenderRequest,
} from "slackmark";

import { NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import { assertPngLimits, assertSourceLimit, deterministicPngFilename } from "./image-output.js";
import type { ImageLimits } from "./image-output.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";

const DEFAULT_MAX_SOURCE_CHARS = 50_000;
const DEFAULT_MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_WIDTH = 4096;
const DEFAULT_MAX_HEIGHT = 4096;
const DEFAULT_VIEWPORT_WIDTH = 1280;
const DEFAULT_VIEWPORT_HEIGHT = 720;
const DEFAULT_DEVICE_SCALE_FACTOR = 2;
const DEFAULT_BACKGROUND_COLOR = "white";

const SECURE_MERMAID_KEYS = [
  "deterministicIDSeed",
  "deterministicIds",
  "maxTextSize",
  "secure",
  "securityLevel",
  "startOnLoad",
];

export type MermaidTheme = "base" | "dark" | "default" | "forest" | "neutral";

export interface MermaidCliRendererOptions {
  readonly runtime: RenderRuntime;
  readonly theme?: MermaidTheme | undefined;
  readonly backgroundColor?: string | undefined;
  readonly deviceScaleFactor?: number | undefined;
  readonly maxSourceChars?: number | undefined;
  readonly maxOutputBytes?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

/**
 * Renders Mermaid fences to PNG bytes with Mermaid CLI's in-process API.
 */
export class MermaidCliRenderer implements ImageRenderer {
  private readonly runtime: RenderRuntime;
  private readonly theme: MermaidTheme;
  private readonly backgroundColor: string;
  private readonly deviceScaleFactor: number;
  private readonly maxSourceChars: number;
  private readonly imageLimits: ImageLimits;
  private readonly optionsFingerprint: string;

  constructor(options: MermaidCliRendererOptions) {
    this.runtime = options.runtime;
    this.theme = options.theme ?? "default";
    this.backgroundColor = options.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.deviceScaleFactor = options.deviceScaleFactor ?? DEFAULT_DEVICE_SCALE_FACTOR;
    this.maxSourceChars = options.maxSourceChars ?? DEFAULT_MAX_SOURCE_CHARS;
    this.imageLimits = {
      maxOutputBytes: options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
      maxWidth: options.maxWidth ?? DEFAULT_MAX_WIDTH,
      maxHeight: options.maxHeight ?? DEFAULT_MAX_HEIGHT,
    };
    this.optionsFingerprint = [
      this.theme,
      this.backgroundColor,
      String(this.deviceScaleFactor),
      String(this.maxSourceChars),
      String(this.imageLimits.maxOutputBytes),
      String(this.imageLimits.maxWidth),
      String(this.imageLimits.maxHeight),
    ].join(":");

    validateOptions({
      backgroundColor: this.backgroundColor,
      deviceScaleFactor: this.deviceScaleFactor,
      maxSourceChars: this.maxSourceChars,
      imageLimits: this.imageLimits,
    });
  }

  canRender(request: RenderRequest): boolean {
    return request.lang.trim().toLowerCase() === "mermaid";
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
        const rendered = await renderMermaid(context, request.source, "png", {
          viewport: {
            width: DEFAULT_VIEWPORT_WIDTH,
            height: DEFAULT_VIEWPORT_HEIGHT,
            deviceScaleFactor: this.deviceScaleFactor,
          },
          backgroundColor: this.backgroundColor,
          mermaidConfig: {
            deterministicIds: true,
            deterministicIDSeed: "slackmark-node",
            logLevel: "fatal",
            maxTextSize: this.maxSourceChars,
            secure: SECURE_MERMAID_KEYS,
            securityLevel: "strict",
            startOnLoad: false,
            theme: this.theme,
          },
        });
        return rendered.data;
      });
    } catch (error) {
      if (error instanceof NodeRenderError) {
        if (error.code === NodeRenderErrorCode.BrowserFailed) {
          throw new ConfigurationError(
            "Unable to launch Chromium for Mermaid rendering; install Puppeteer's browser or set render.launchOptions.executablePath.",
            { cause: error },
          );
        }
        if (error.code !== NodeRenderErrorCode.RenderFailed) {
          throw error;
        }
      }
      throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "Mermaid rendering failed");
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

function validateOptions(renderer: {
  readonly backgroundColor: string;
  readonly deviceScaleFactor: number;
  readonly maxSourceChars: number;
  readonly imageLimits: ImageLimits;
}): void {
  if (renderer.backgroundColor.length === 0) {
    throw new RangeError("backgroundColor must not be empty");
  }
  validatePositiveFinite(renderer.deviceScaleFactor, "deviceScaleFactor");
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
