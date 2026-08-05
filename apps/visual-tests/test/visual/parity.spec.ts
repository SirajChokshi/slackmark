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

test("markdown blockquote paragraphs space labels without changing nested geometry", async ({
  page,
}) => {
  const fixture = page.locator('[data-fixture="markdown-task-layout-light"]');
  const checkboxes = fixture.locator('input[type="checkbox"]');
  await expect(checkboxes).toHaveCount(2);
  await expect(
    fixture.getByRole("checkbox", { name: "Parent task Before After", exact: true }),
  ).toHaveCount(1);
  await expect(fixture.getByRole("checkbox", { name: "Child task", exact: true })).toHaveCount(1);
  await expect(
    fixture.getByRole("checkbox", {
      name: "Parent task Before After Child task",
      exact: true,
    }),
  ).toHaveCount(0);

  const parentTask = fixture.locator(
    'li:has(> span > input[aria-label="Parent task Before After"])',
  );
  const geometry = await parentTask.evaluate((item) => {
    const parentCheckbox = item.querySelector<HTMLInputElement>(
      ':scope > span > input[type="checkbox"]',
    );
    const content = item.querySelector<HTMLElement>(":scope > div");
    const parentParagraph = content?.querySelector<HTMLElement>(":scope > div");
    const quote = content?.querySelector<HTMLElement>(":scope > blockquote");
    const quoteParagraphs = quote?.querySelectorAll<HTMLElement>(":scope > div");
    const beforeParagraph = quoteParagraphs?.item(0);
    const afterParagraph = quoteParagraphs?.item(1);
    const childItem = quote?.querySelector<HTMLElement>(":scope > ul > li");
    const childCheckbox = childItem?.querySelector<HTMLInputElement>(
      ':scope > span > input[type="checkbox"]',
    );
    const childLabel = childItem?.querySelectorAll<HTMLElement>(":scope > span").item(1);
    if (
      parentCheckbox === null ||
      content === null ||
      parentParagraph === null ||
      parentParagraph === undefined ||
      quote === null ||
      beforeParagraph === null ||
      beforeParagraph === undefined ||
      afterParagraph === null ||
      afterParagraph === undefined ||
      childItem === null ||
      childCheckbox === null ||
      childCheckbox === undefined ||
      childLabel === null ||
      childLabel === undefined
    ) {
      throw new Error("Nested task geometry fixture is incomplete");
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
      childCheckbox: bounds(childCheckbox),
      childItem: bounds(childItem),
      childLabel: bounds(childLabel),
      afterParagraph: bounds(afterParagraph),
      beforeParagraph: bounds(beforeParagraph),
      parentCheckbox: bounds(parentCheckbox),
      parentItem: bounds(item),
      parentParagraph: bounds(parentParagraph),
      quote: bounds(quote),
    };
  });

  expect(geometry.parentCheckbox.width).toBeGreaterThan(0);
  expect(geometry.parentCheckbox.height).toBeGreaterThan(0);
  expect(geometry.childCheckbox.width).toBeGreaterThan(0);
  expect(geometry.childCheckbox.height).toBeGreaterThan(0);
  expect(geometry.parentCheckbox.right).toBeLessThanOrEqual(geometry.parentParagraph.x);
  expect(geometry.parentCheckbox.y).toBeLessThan(geometry.parentParagraph.bottom);
  expect(geometry.parentCheckbox.bottom).toBeGreaterThan(geometry.parentParagraph.y);
  expect(geometry.quote.y).toBeGreaterThanOrEqual(geometry.parentParagraph.bottom);
  expect(geometry.beforeParagraph.x).toBeGreaterThan(geometry.parentParagraph.x);
  expect(geometry.afterParagraph.x).toBe(geometry.beforeParagraph.x);
  expect(geometry.afterParagraph.y).toBeGreaterThanOrEqual(geometry.beforeParagraph.bottom);
  expect(geometry.childItem.x).toBeGreaterThan(geometry.afterParagraph.x);
  expect(geometry.childItem.y).toBeGreaterThanOrEqual(geometry.afterParagraph.bottom);
  expect(geometry.childCheckbox.x).toBeGreaterThan(geometry.parentCheckbox.x);
  expect(geometry.childCheckbox.right).toBeLessThanOrEqual(geometry.childLabel.x);
  expect(geometry.childCheckbox.y).toBeLessThan(geometry.childLabel.bottom);
  expect(geometry.childCheckbox.bottom).toBeGreaterThan(geometry.childLabel.y);
  expect(geometry.parentItem.bottom).toBeGreaterThanOrEqual(geometry.childItem.bottom);
});

test("Chrome names blank inputs and only image-shaped future fallbacks", async ({ page }) => {
  const fixture = page.locator('[data-fixture="accessibility-fallbacks-light"]');

  await expect(fixture.getByRole("textbox", { name: "Text input", exact: true })).toHaveCount(1);
  await expect(fixture.getByRole("img", { name: "Architecture diagram", exact: true })).toHaveCount(
    1,
  );
  await expect(fixture.getByRole("img", { name: "Processing status", exact: true })).toHaveCount(0);

  const unrelated = fixture.locator(
    '[data-unhandled-block][data-block-type="image_processing_status"]',
  );
  await expect(unrelated).toHaveAttribute("role", "note");
  await expect(unrelated).not.toHaveAttribute("aria-label");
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
