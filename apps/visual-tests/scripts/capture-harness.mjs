// Screenshots the react-blockkit render of parity fixtures from the running
// harness (`pnpm --filter @slackmark/visual-tests dev`, port 3011) with the
// exact browser settings the Playwright suite uses, so the PNGs can be laid
// beside Builder captures from capture-builder.mjs and diffed with
// compare-captures.mjs — including fixtures that still carry `pendingParity`
// and therefore never produce a `-actual.png` in test-results.
//
// Usage (from apps/visual-tests):
//   node --experimental-strip-types scripts/capture-harness.mjs [fixture-id ...]
//   BKB_HARNESS_URL=http://127.0.0.1:3011/visual  BKB_OUT=test-results/harness

import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { VISUAL_FIXTURES } from "../src/visual-fixtures.ts";

const harnessUrl = process.env["BKB_HARNESS_URL"] ?? "http://127.0.0.1:3011/visual";
const outDir = process.env["BKB_OUT"] ?? "test-results/harness";
const requested = process.argv.slice(2);

function selectFixtures() {
  if (requested.length === 0) {
    return VISUAL_FIXTURES;
  }
  const wanted = new Set(requested);
  const selected = VISUAL_FIXTURES.filter(
    (fixture) => wanted.has(fixture.id) || wanted.has(fixture.id.replace(/-(light|dark)$/, "")),
  );
  if (selected.length === 0) {
    throw new Error(`No fixtures match: ${requested.join(", ")}`);
  }
  return selected;
}

async function main() {
  const fixtures = selectFixtures();
  await mkdir(outDir, { recursive: true });
  // Mirrors playwright.config.ts so harness PNGs are byte-comparable with the
  // suite's own screenshots.
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext({
      colorScheme: "light",
      deviceScaleFactor: 1,
      timezoneId: "America/Los_Angeles",
      viewport: { width: 1200, height: 900 },
    });
    const page = await context.newPage();
    await page.goto(harnessUrl);
    await page.locator("[data-visual-ready='true']").waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const fixture of fixtures) {
      const renderer = page.locator(`[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
      await renderer.locator("img").evaluateAll(async (images) => {
        await Promise.all(
          images.map(
            (image) =>
              new Promise((resolve) => {
                if (image.complete) {
                  resolve(undefined);
                  return;
                }
                image.addEventListener("load", () => resolve(undefined), { once: true });
                image.addEventListener("error", () => resolve(undefined), { once: true });
              }),
          ),
        );
      });
      const path = `${outDir}/${fixture.id}.png`;
      await renderer.screenshot({ path, animations: "disabled", caret: "hide", scale: "css" });
      const box = await renderer.boundingBox();
      process.stdout.write(
        `${fixture.id}: ${String(box === null ? "?" : Math.round(box.width))}x${String(
          box === null ? "?" : Math.round(box.height),
        )} -> ${path}\n`,
      );
    }
  } finally {
    await browser.close();
  }
}

await main();
