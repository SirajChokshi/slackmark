import { defineConfig } from "tsdown";

const shared = {
  format: ["esm"],
  platform: "node",
  fixedExtension: false,
  dts: false,
  sourcemap: true,
  target: "node22",
  outDir: "dist",
  deps: {
    neverBundle: ["katex", "mermaid", "puppeteer", "slackmark", "slackmark/slack"],
  },
  outputOptions: {
    codeSplitting: false,
  },
} as const;

export default defineConfig([
  { ...shared, entry: { index: "src/index.ts" }, clean: true },
  { ...shared, entry: { renderers: "src/renderers.ts" }, clean: false },
  { ...shared, entry: { puppeteer: "src/puppeteer.ts" }, clean: false },
]);
