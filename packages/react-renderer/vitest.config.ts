import stylex from "@stylexjs/unplugin/rollup";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    stylex({
      dev: true,
      useCSSLayers: true,
    }),
    react(),
  ],
  test: {
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    environment: "jsdom",
    restoreMocks: true,
    setupFiles: ["test/setup.ts"],
  },
});
