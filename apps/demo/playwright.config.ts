import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/visual",
  outputDir: "./test-results",
  snapshotPathTemplate: "{testDir}/goldens/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3010",
    channel: "chrome",
    colorScheme: "light",
    deviceScaleFactor: 1,
    // Headless by default so local test runs don't spawn visible Chrome
    // windows. Set PLAYWRIGHT_HEADED=1 for golden regeneration/debugging
    // (goldens were captured in headed Chrome; new-headless uses the same
    // engine, and the parity thresholds absorb the residual delta).
    headless: process.env.PLAYWRIGHT_HEADED !== "1",
    viewport: {
      width: 1200,
      height: 900,
    },
  },
  webServer: {
    command: "pnpm run prepare:packages && pnpm exec waku dev --host 127.0.0.1 --port 3010",
    reuseExistingServer: true,
    timeout: 120_000,
    url: "http://127.0.0.1:3010/visual",
  },
});
