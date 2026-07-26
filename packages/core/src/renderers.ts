/**
 * First-party hosted image renderers. None are enabled by default.
 */

export { isConfigurationError, isOperationError } from "./errors.js";

export { KrokiRenderer, KROKI_DIAGRAM_TYPES } from "./renderers/kroki-renderer.js";
export type { KrokiRendererOptions } from "./renderers/kroki-renderer.js";

export { MermaidInkRenderer } from "./renderers/mermaid-ink-renderer.js";
export type {
  MermaidInkRendererOptions,
  MermaidInkTheme,
} from "./renderers/mermaid-ink-renderer.js";

export { CodeCogsRenderer } from "./renderers/codecogs-renderer.js";
export type { CodeCogsRendererOptions } from "./renderers/codecogs-renderer.js";

export { QuickChartRenderer } from "./renderers/quickchart-renderer.js";
export type { QuickChartRendererOptions } from "./renderers/quickchart-renderer.js";
