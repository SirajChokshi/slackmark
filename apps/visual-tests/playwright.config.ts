import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/visual",
  outputDir: "./test-results",
  snapshotPathTemplate: "{testDir}/goldens/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3011",
    channel: "chrome",
    colorScheme: "light",
    deviceScaleFactor: 1,
    headless: process.env.PLAYWRIGHT_HEADED !== "1",
    // The choices-pickers goldens bake Pacific-time datetimepicker labels;
    // pinning the zone keeps the suite deterministic across machines.
    timezoneId: "America/Los_Angeles",
    viewport: {
      width: 1200,
      height: 900,
    },
  },
  webServer: {
    command:
      "pnpm --workspace-root run prepare:packages && pnpm exec waku dev --host 127.0.0.1 --port 3011",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    url: "http://127.0.0.1:3011/visual",
  },
});
