import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import type { OperationContext, RenderRequest, UrlImage, UrlImageRenderer } from "../types.js";

import { deflateBase64Url } from "./encoding.js";
import { invalidRendererOptions, snapshotRendererOptions } from "./renderer-options.js";
import { normalizeBaseUrl, normalizeFenceLanguage } from "./url-utils.js";

const DEFAULT_MERMAID_INK_BASE_URL = "https://mermaid.ink";
const DEFAULT_MERMAID_INK_BACKGROUND = "!white";

export type MermaidInkTheme = "default" | "neutral" | "dark" | "forest";

export interface MermaidInkRendererOptions {
  readonly baseUrl?: string;
  readonly theme?: MermaidInkTheme;
  /**
   * mermaid.ink color value, such as `!white` or `FF0000`.
   */
  readonly bgColor?: string;
}

interface MermaidInkState {
  readonly code: string;
  readonly mermaid: {
    readonly theme: MermaidInkTheme;
  };
}

/**
 * Produces mermaid.ink pako-state PNG URLs without performing network I/O.
 */
export class MermaidInkRenderer implements UrlImageRenderer {
  readonly id: string;
  readonly output: "url";
  private readonly baseUrl: string;
  private readonly theme: MermaidInkTheme;
  private readonly bgColor: string;

  constructor(options: MermaidInkRendererOptions = {}) {
    const validated = snapshotRendererOptions(
      options,
      ["baseUrl", "theme", "bgColor"],
      "MermaidInkRenderer",
    );
    this.id = "mermaid-ink";
    this.output = "url";
    this.baseUrl = normalizeBaseUrl(
      validated.baseUrl === undefined ? DEFAULT_MERMAID_INK_BASE_URL : validated.baseUrl,
    );
    this.theme = validated.theme === undefined ? "default" : validated.theme;
    this.bgColor =
      validated.bgColor === undefined ? DEFAULT_MERMAID_INK_BACKGROUND : validated.bgColor;
    if (
      !["default", "neutral", "dark", "forest"].includes(this.theme) ||
      typeof this.bgColor !== "string" ||
      this.bgColor.length === 0
    ) {
      throw invalidRendererOptions("MermaidInkRenderer theme or bgColor is invalid");
    }
  }

  canRender(req: RenderRequest): boolean {
    return normalizeFenceLanguage(req.lang) === "mermaid";
  }

  async render(req: RenderRequest, _context: OperationContext): Promise<UrlImage | null> {
    if (!this.canRender(req)) {
      return null;
    }

    const state: MermaidInkState = {
      code: req.source,
      mermaid: { theme: this.theme },
    };
    const encoded = await deflateBase64Url(JSON.stringify(state));
    const imageUrl =
      `${this.baseUrl}/img/pako:${encoded}` +
      `?type=png&bgColor=${encodeURIComponent(this.bgColor)}`;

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
