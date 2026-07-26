// Re-exported per entry: a caught error may come from any copy of the class, so the guard
// has to be reachable from whichever entry the caller imported.
export { isNodeRenderError } from "./errors.js";

export { LocalKatexAssetLoader } from "./katex-assets.js";
export type { KatexAssetLoader } from "./katex-assets.js";

export { LocalMermaidAssetLoader } from "./mermaid-assets.js";
export type { MermaidAssetLoader } from "./mermaid-assets.js";

export { PuppeteerBrowserLauncher, PuppeteerRenderRuntime } from "./puppeteer-render-runtime.js";
export type {
  BrowserHandle,
  BrowserLauncher,
  CloseBehavior,
  PuppeteerLaunch,
  PuppeteerRenderJob,
  PuppeteerRenderRuntimeOptions,
  RenderRuntime,
  WorkQueueStatus,
} from "./puppeteer-render-runtime.js";
