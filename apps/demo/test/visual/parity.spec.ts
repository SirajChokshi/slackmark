import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { VISUAL_FIXTURES } from "../../src/visual-fixtures.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/visual");
  await page.locator("[data-visual-ready='true']").waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
});

for (const fixture of VISUAL_FIXTURES) {
  test(fixture.id, async ({ page }, testInfo) => {
    if (fixture.pendingParity !== undefined) {
      testInfo.fixme(true, `Pending parity: ${fixture.pendingParity}`);
    }
    const goldenPath = testInfo.snapshotPath(`${fixture.id}.png`);
    expect(existsSync(goldenPath), `Missing Builder golden: ${goldenPath}`).toBe(true);
    const renderer = page.locator(`[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
    await expect(renderer).toBeVisible();
    await renderer.locator("img").evaluateAll(async (images) => {
      await Promise.all(
        images.map(
          (image) =>
            new Promise<void>((resolve) => {
              if (image.complete) {
                resolve();
                return;
              }
              image.addEventListener("load", () => resolve(), { once: true });
              image.addEventListener("error", () => resolve(), { once: true });
            }),
        ),
      );
    });
    // threshold is the per-pixel YIQ tolerance (0.2 absorbs sub-threshold
    // anti-aliasing noise between two same-version Chrome rasterizations);
    // maxDiffPixels 0 still requires every pixel to be within it.
    await expect(renderer).toHaveScreenshot(`${fixture.id}.png`, {
      animations: "disabled",
      caret: "hide",
      threshold: 0.2,
      ...(fixture.maxDiffPixelRatio === undefined
        ? { maxDiffPixels: 0 }
        : { maxDiffPixelRatio: fixture.maxDiffPixelRatio }),
    });
  });
}
