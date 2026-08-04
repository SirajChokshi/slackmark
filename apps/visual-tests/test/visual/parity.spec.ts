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

test("markdown loose task has hanging-indent geometry", async ({ page }) => {
  const task = page.locator(
    '[data-fixture="markdown-task-layout-light"] li:has(> span > input[type="checkbox"])',
  );
  await expect(task).toHaveCount(1);
  await expect(task.locator("input")).toHaveAttribute(
    "aria-label",
    "First loose paragraph Second loose paragraph",
  );

  const geometry = await task.evaluate((item) => {
    const checkbox = item.querySelector<HTMLInputElement>(':scope > span > input[type="checkbox"]');
    const content = item.querySelector<HTMLElement>(":scope > div");
    const paragraphs = content?.querySelectorAll<HTMLElement>(":scope > div");
    const firstParagraph = paragraphs?.item(0);
    const secondParagraph = paragraphs?.item(1);
    const nestedItem = content?.querySelector<HTMLElement>(":scope > ul > li");
    if (
      checkbox === null ||
      content === null ||
      firstParagraph === null ||
      firstParagraph === undefined ||
      secondParagraph === null ||
      secondParagraph === undefined ||
      nestedItem === null
    ) {
      throw new Error("Loose task geometry fixture is incomplete");
    }
    const bounds = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        bottom: box.bottom,
        height: box.height,
        right: box.right,
        width: box.width,
        x: box.x,
        y: box.y,
      };
    };
    return {
      checkbox: bounds(checkbox),
      firstParagraph: bounds(firstParagraph),
      item: bounds(item),
      nestedItem: bounds(nestedItem),
      secondParagraph: bounds(secondParagraph),
    };
  });

  expect(geometry.checkbox.width).toBeGreaterThan(0);
  expect(geometry.checkbox.height).toBeGreaterThan(0);
  expect(geometry.checkbox.right).toBeLessThanOrEqual(geometry.firstParagraph.x);
  expect(geometry.checkbox.y).toBeLessThan(geometry.firstParagraph.bottom);
  expect(geometry.checkbox.bottom).toBeGreaterThan(geometry.firstParagraph.y);
  expect(geometry.secondParagraph.x).toBe(geometry.firstParagraph.x);
  expect(geometry.secondParagraph.y).toBeGreaterThanOrEqual(geometry.firstParagraph.bottom);
  expect(geometry.nestedItem.x).toBeGreaterThan(geometry.firstParagraph.x);
  expect(geometry.nestedItem.y).toBeGreaterThanOrEqual(geometry.secondParagraph.bottom);
  expect(geometry.item.bottom).toBeGreaterThanOrEqual(geometry.nestedItem.bottom);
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
