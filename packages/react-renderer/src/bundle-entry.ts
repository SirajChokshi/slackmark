/**
 * Vite-only bundle entry. The base stylesheet must reach the CSS bundle as a
 * side-effect import, but `tsc` preserves side-effect imports in declaration
 * emit — shipping `import "./base.css"` in `dist/index.d.ts` breaks consumers
 * that type-check declarations (no `base.css` ships in `dist/`). Keeping the
 * import here, outside `tsconfig.build.json`, keeps declarations truthful.
 */
import "./base.css";

export * from "./index.js";
