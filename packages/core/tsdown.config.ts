import { defineConfig } from "tsdown";

/**
 * One config per entry so we can set `outputOptions.codeSplitting: false`.
 * Multi-entry + codeSplitting:false is invalid in Rolldown; without it tsdown
 * emits shared chunks (e.g. constants-*.js) that break pack-list parity with
 * the previous tsup `splitting: false` output.
 */
const shared = {
  format: ["esm"] as const,
  platform: "neutral" as const,
  fixedExtension: false,
  dts: false,
  sourcemap: true,
  target: "es2023",
  outDir: "dist",
  outputOptions: {
    codeSplitting: false,
  },
};

export default defineConfig([
  {
    ...shared,
    entry: { index: "src/index.ts" },
    clean: true,
  },
  {
    ...shared,
    entry: { renderers: "src/renderers.ts" },
    clean: false,
  },
  {
    ...shared,
    entry: { slack: "src/slack.ts" },
    clean: false,
  },
]);
