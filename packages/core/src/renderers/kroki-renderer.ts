import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import type { OperationContext, RenderRequest, UrlImage, UrlImageRenderer } from "../types.js";

import { deflateBase64Url } from "./encoding.js";
import { invalidRendererOptions, snapshotRendererOptions } from "./renderer-options.js";
import { normalizeBaseUrl, normalizeFenceLanguage } from "./url-utils.js";

const DEFAULT_KROKI_BASE_URL = "https://kroki.io";

/**
 * Fence-language aliases for Kroki's supported diagram types.
 *
 * @see https://docs.kroki.io/kroki/setup/usage/
 */
export const KROKI_DIAGRAM_TYPES: Readonly<Record<string, string>> = Object.freeze({
  blockdiag: "blockdiag",
  bpmn: "bpmn",
  bytefield: "bytefield",
  c4: "c4plantuml",
  c4plantuml: "c4plantuml",
  d2: "d2",
  dbml: "dbml",
  ditaa: "ditaa",
  dot: "graphviz",
  erd: "erd",
  excalidraw: "excalidraw",
  graphviz: "graphviz",
  mermaid: "mermaid",
  nomnoml: "nomnoml",
  pikchr: "pikchr",
  plantuml: "plantuml",
  puml: "plantuml",
  structurizr: "structurizr",
  svgbob: "svgbob",
  symbolator: "symbolator",
  tikz: "tikz",
  umlet: "umlet",
  vega: "vega",
  "vega-lite": "vegalite",
  vegalite: "vegalite",
  wavedrom: "wavedrom",
  wireviz: "wireviz",
});

export interface KrokiRendererOptions {
  readonly baseUrl?: string;
  /**
   * Additional or replacement fence-language aliases, merged over the defaults.
   */
  readonly diagramTypes?: Readonly<Record<string, string>>;
}

/**
 * Produces durable Kroki GET URLs without performing network I/O.
 */
export class KrokiRenderer implements UrlImageRenderer {
  readonly id: string;
  readonly output: "url";
  private readonly baseUrl: string;
  private readonly diagramTypes: Readonly<Record<string, string>>;

  constructor(options: KrokiRendererOptions = {}) {
    const validated = snapshotRendererOptions(
      options,
      ["baseUrl", "diagramTypes"],
      "KrokiRenderer",
    );
    this.id = "kroki";
    this.output = "url";
    this.baseUrl = normalizeBaseUrl(
      validated.baseUrl === undefined ? DEFAULT_KROKI_BASE_URL : validated.baseUrl,
    );
    this.diagramTypes = Object.freeze({
      ...KROKI_DIAGRAM_TYPES,
      ...validateDiagramTypes(validated.diagramTypes),
    });
  }

  canRender(req: RenderRequest): boolean {
    return this.diagramTypes[normalizeFenceLanguage(req.lang)] !== undefined;
  }

  async render(req: RenderRequest, _context: OperationContext): Promise<UrlImage | null> {
    const diagramType = this.diagramTypes[normalizeFenceLanguage(req.lang)];
    if (diagramType === undefined) {
      return null;
    }

    const encoded = await deflateBase64Url(req.source);
    const imageUrl = `${this.baseUrl}/${encodeURIComponent(diagramType)}/png/${encoded}`;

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

function validateDiagramTypes(
  value: Readonly<Record<string, string>> | undefined,
): Readonly<Record<string, string>> {
  if (value === undefined) {
    return {};
  }
  let keys: ReadonlyArray<string>;
  try {
    keys = Object.keys(value);
  } catch (cause) {
    throw invalidRendererOptions("KrokiRenderer.diagramTypes could not be inspected", cause);
  }
  const snapshot = snapshotRendererOptions(value, keys, "KrokiRenderer.diagramTypes");
  for (const [language, diagramType] of Object.entries(snapshot)) {
    if (language.length === 0 || typeof diagramType !== "string" || diagramType.length === 0) {
      throw invalidRendererOptions("KrokiRenderer.diagramTypes values must be nonempty strings");
    }
  }
  return snapshot;
}
