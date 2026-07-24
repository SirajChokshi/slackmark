import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import type { OperationContext, RenderRequest, UrlImage, UrlImageRenderer } from "../types.js";

import { invalidRendererOptions, snapshotRendererOptions } from "./renderer-options.js";
import { normalizeBaseUrl, normalizeFenceLanguage } from "./url-utils.js";

const DEFAULT_CODECOGS_BASE_URL = "https://latex.codecogs.com";
const DEFAULT_CODECOGS_DPI = 200;
const MATH_FENCE_LANGUAGES: ReadonlySet<string> = new Set(["katex", "latex", "math", "tex"]);

export interface CodeCogsRendererOptions {
  readonly baseUrl?: string;
  readonly dpi?: number;
}

/**
 * Produces deterministic CodeCogs `png.image` URLs for display math.
 */
export class CodeCogsRenderer implements UrlImageRenderer {
  readonly id: string;
  readonly output: "url";
  private readonly baseUrl: string;
  private readonly dpi: number;

  constructor(options: CodeCogsRendererOptions = {}) {
    const validated = snapshotRendererOptions(options, ["baseUrl", "dpi"], "CodeCogsRenderer");
    this.id = "codecogs";
    this.output = "url";
    this.baseUrl = normalizeBaseUrl(
      validated.baseUrl === undefined ? DEFAULT_CODECOGS_BASE_URL : validated.baseUrl,
    );
    this.dpi = validated.dpi === undefined ? DEFAULT_CODECOGS_DPI : validated.dpi;

    if (!Number.isInteger(this.dpi) || this.dpi <= 0) {
      throw invalidRendererOptions("dpi must be a positive integer");
    }
  }

  canRender(req: RenderRequest): boolean {
    return MATH_FENCE_LANGUAGES.has(normalizeFenceLanguage(req.lang));
  }

  async render(req: RenderRequest, _context: OperationContext): Promise<UrlImage | null> {
    if (!this.canRender(req)) {
      return null;
    }

    const formula = `\\dpi{${String(this.dpi)}} ${req.source}`;
    const imageUrl = `${this.baseUrl}/png.image?${encodeURIComponent(formula)}`;

    // https://docs.slack.dev/reference/block-kit/blocks/image-block
    if (imageUrl.length > IMAGE_URL_MAX_CHARS) {
      return null;
    }
    return {
      kind: "url",
      imageUrl,
      altText: req.altText,
    };
  }
}
