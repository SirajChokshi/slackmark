import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import type { OperationContext, RenderRequest, UrlImage, UrlImageRenderer } from "../types.js";

import { normalizeBaseUrl, normalizeFenceLanguage } from "./url-utils.js";

const DEFAULT_QUICKCHART_BASE_URL = "https://quickchart.io";
const DEFAULT_QUICKCHART_WIDTH = 500;
const DEFAULT_QUICKCHART_HEIGHT = 300;
const DEFAULT_QUICKCHART_BACKGROUND = "white";
const DEFAULT_QUICKCHART_DEVICE_PIXEL_RATIO = 2;
const CHART_FENCE_LANGUAGES: ReadonlySet<string> = new Set([
  "chart",
  "chart.js",
  "chartjs",
  "quickchart",
]);

export interface QuickChartRendererOptions {
  readonly baseUrl?: string;
  readonly width?: number;
  readonly height?: number;
  readonly backgroundColor?: string;
  readonly devicePixelRatio?: number;
}

/**
 * Produces full, durable QuickChart GET URLs. It never uses the expiring
 * `/chart/create` short-URL API.
 */
export class QuickChartRenderer implements UrlImageRenderer {
  readonly id: string;
  readonly output: "url";
  private readonly baseUrl: string;
  private readonly width: number;
  private readonly height: number;
  private readonly backgroundColor: string;
  private readonly devicePixelRatio: number;

  constructor(options: QuickChartRendererOptions = {}) {
    this.id = "quickchart";
    this.output = "url";
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_QUICKCHART_BASE_URL);
    this.width = options.width ?? DEFAULT_QUICKCHART_WIDTH;
    this.height = options.height ?? DEFAULT_QUICKCHART_HEIGHT;
    this.backgroundColor = options.backgroundColor ?? DEFAULT_QUICKCHART_BACKGROUND;
    this.devicePixelRatio = options.devicePixelRatio ?? DEFAULT_QUICKCHART_DEVICE_PIXEL_RATIO;

    if (!Number.isInteger(this.width) || this.width <= 0) {
      throw new RangeError("width must be a positive integer");
    }
    if (!Number.isInteger(this.height) || this.height <= 0) {
      throw new RangeError("height must be a positive integer");
    }
    if (!Number.isFinite(this.devicePixelRatio) || this.devicePixelRatio <= 0) {
      throw new RangeError("devicePixelRatio must be positive");
    }
  }

  canRender(req: RenderRequest): boolean {
    return CHART_FENCE_LANGUAGES.has(normalizeFenceLanguage(req.lang));
  }

  async render(req: RenderRequest, _context: OperationContext): Promise<UrlImage | null> {
    if (!this.canRender(req)) {
      return null;
    }

    const query = [
      `c=${encodeURIComponent(req.source)}`,
      `width=${String(this.width)}`,
      `height=${String(this.height)}`,
      `backgroundColor=${encodeURIComponent(this.backgroundColor)}`,
      `devicePixelRatio=${String(this.devicePixelRatio)}`,
      "format=png",
    ].join("&");
    const imageUrl = `${this.baseUrl}/chart?${query}`;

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
