import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["esm"],
  platform: "node",
  fixedExtension: false,
  dts: false,
  sourcemap: true,
  target: "node22",
  outDir: "dist",
  deps: {
    neverBundle: ["@mermaid-js/mermaid-cli", "katex", "puppeteer", "slackmark", "slackmark/slack"],
  },
  outputOptions: {
    codeSplitting: false,
  },
});
