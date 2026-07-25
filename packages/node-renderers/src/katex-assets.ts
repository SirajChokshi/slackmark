import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { NodeRenderErrorCode, normalizeNodeRenderError } from "./errors.js";

const resolver = createRequire(import.meta.url);
const WOFF2_URL_RE = /url\(fonts\/([A-Za-z0-9_-]+\.woff2)\)/g;
const LEGACY_FONT_SOURCE_RE =
  /, url\(fonts\/[A-Za-z0-9_-]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g;

/**
 * Loads browser-ready KaTeX CSS without external network dependencies.
 */
export interface KatexAssetLoader {
  loadCss(): Promise<string>;
  loadScript(): Promise<string>;
}

/**
 * Reads KaTeX's installed CSS/fonts and embeds WOFF2 files as data URLs once.
 */
export class LocalKatexAssetLoader implements KatexAssetLoader {
  private cssPromise: Promise<string> | undefined;
  private scriptPromise: Promise<string> | undefined;

  constructor() {
    this.cssPromise = undefined;
    this.scriptPromise = undefined;
  }

  loadScript(): Promise<string> {
    this.scriptPromise ??= readFile(resolver.resolve("katex/dist/katex.min.js"), "utf8").catch(
      (error: unknown) => {
        this.scriptPromise = undefined;
        throw normalizeNodeRenderError(
          error,
          NodeRenderErrorCode.AssetMissing,
          "Unable to load local KaTeX script",
          "asset_load",
          false,
        );
      },
    );
    return this.scriptPromise;
  }

  loadCss(): Promise<string> {
    this.cssPromise ??= this.loadCssFromPackage().catch((error: unknown) => {
      this.cssPromise = undefined;
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.AssetMissing,
        "Unable to load local KaTeX assets",
        "asset_load",
        false,
      );
    });
    return this.cssPromise;
  }

  private async loadCssFromPackage(): Promise<string> {
    const cssPath = resolver.resolve("katex/dist/katex.css");
    const css = await readFile(cssPath, "utf8");
    const fontNames = new Set<string>();
    for (const match of css.matchAll(WOFF2_URL_RE)) {
      const fontName = match[1];
      if (fontName !== undefined) {
        fontNames.add(fontName);
      }
    }

    const encodedFonts = await Promise.all(
      [...fontNames].map(async (fontName): Promise<readonly [string, string]> => {
        const data = await readFile(join(dirname(cssPath), "fonts", fontName));
        return [fontName, data.toString("base64")];
      }),
    );

    let embedded = css.replace(LEGACY_FONT_SOURCE_RE, "");
    for (const [fontName, base64] of encodedFonts) {
      embedded = embedded.replaceAll(
        `url(fonts/${fontName})`,
        `url(data:font/woff2;base64,${base64})`,
      );
    }
    return embedded;
  }
}
