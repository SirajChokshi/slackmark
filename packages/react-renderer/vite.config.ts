import stylex from "@stylexjs/unplugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    stylex({
      devMode: "off",
      useCSSLayers: true,
    }),
    react(),
  ],
  resolve: {
    // Prefer the parser stack's universal decoder over its DOM-optimized
    // browser export so the same package bundle remains importable during SSR.
    conditions: ["workerd", "module", "browser", "development|production"],
  },
  build: {
    lib: {
      // bundle-entry adds the base.css side effect that must stay out of
      // declaration emit (see src/bundle-entry.ts).
      entry: "src/bundle-entry.ts",
      formats: ["es", "cjs"],
      fileName: (format): string => (format === "es" ? "index.js" : "index.cjs"),
      cssFileName: "styles",
    },
    cssCodeSplit: false,
    sourcemap: true,
    rollupOptions: {
      external: ["react", "react-dom", "react/jsx-runtime"],
    },
  },
});
