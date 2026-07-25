import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { NodeRenderError, NodeRenderErrorCode } from "./errors.js";

const resolver = createRequire(import.meta.url);

export interface MermaidAssetLoader {
  loadScript(): Promise<string>;
}

export class LocalMermaidAssetLoader implements MermaidAssetLoader {
  private scriptPromise: Promise<string> | undefined;

  constructor() {
    this.scriptPromise = undefined;
  }

  loadScript(): Promise<string> {
    this.scriptPromise ??= readFile(resolver.resolve("mermaid/dist/mermaid.min.js"), "utf8").catch(
      (error: unknown) => {
        this.scriptPromise = undefined;
        throw new NodeRenderError(
          NodeRenderErrorCode.AssetMissing,
          "Unable to load Mermaid browser assets",
          {
            stage: "asset_load",
            retryable: false,
            cause: error,
          },
        );
      },
    );
    return this.scriptPromise;
  }
}
