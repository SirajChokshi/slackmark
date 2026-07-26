// Re-exported per entry: a caught error may come from any copy of the class, so the guard
// has to be reachable from whichever entry the caller imported.
export { isNodeRenderError } from "./errors.js";

export { KatexRenderer } from "./katex-renderer.js";
export type { KatexRendererOptions } from "./katex-renderer.js";

export { MermaidRenderer } from "./mermaid-renderer.js";
export type { MermaidRendererOptions, MermaidTheme } from "./mermaid-renderer.js";
