/**
 * First-party hosted image renderers. None are enabled by default.
 */

// Re-exported per entry: this entry throws both, and the guards are the documented
// replacement for `instanceof` precisely because each entry carries its own class copy.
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
