import { defineConfig } from "@playwright/test";

const desktopViewport = {
  height: 800,
  width: 1280,
};

const mobileViewport = {
  height: 844,
  width: 390,
};

export default defineConfig({
  testDir: "./test/site",
  outputDir: "./test-results/site",
  fullyParallel: false,
  workers: 1,
  projects: [
    {
      name: "desktop-light",
      use: {
        colorScheme: "light",
        viewport: desktopViewport,
      },
    },
    {
      name: "desktop-dark",
      use: {
        colorScheme: "dark",
        viewport: desktopViewport,
      },
    },
    {
      name: "mobile-light",
      use: {
        colorScheme: "light",
        hasTouch: true,
        isMobile: true,
        viewport: mobileViewport,
      },
    },
    {
      name: "mobile-dark",
      use: {
        colorScheme: "dark",
        hasTouch: true,
        isMobile: true,
        viewport: mobileViewport,
      },
    },
  ],
  use: {
    baseURL: "http://127.0.0.1:3010",
    channel: "chrome",
    deviceScaleFactor: 1,
    headless: process.env.PLAYWRIGHT_HEADED !== "1",
  },
  webServer: {
    command:
      "pnpm --workspace-root run prepare:packages && pnpm --filter @slackmark/site exec waku dev --host 127.0.0.1 --port 3010",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    url: "http://127.0.0.1:3010/slackmark",
  },
});
