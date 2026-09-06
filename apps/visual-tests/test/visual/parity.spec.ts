import { expect, test, type Locator, type Page } from "@playwright/test";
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
    const childLabel = childItem?.querySelector<HTMLElement>(":scope > div");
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

test("empty select uses body text color after a pick", async ({ page }) => {
  const fixture = page.locator('[data-fixture="single-selects-light"]');
  const select = fixture.getByRole("combobox", { name: "Person" });
  // The search input paints transparent while closed; the visible value is
  // the face beside it (Builder placeholder tone #5e5d60, body tone once
  // picked). Picking goes through Slack's popover list.
  const face = select.locator("xpath=..").locator("[data-select-value]");
  await expect(face).toHaveCSS("color", "rgb(94, 93, 96)");
  await select.locator("xpath=..").click();
  await fixture.getByRole("option", { name: "Preview option" }).click();
  await expect(face).toHaveCSS("color", "rgb(29, 28, 29)");
  await expect(face).toHaveText("Preview option");
});

test("select lists follow the keyboard, not the pointer", async ({ page }) => {
  const fixture = page.locator('[data-fixture="single-selects-light"]');
  const select = fixture.getByRole("combobox", { name: "Static" });
  await select.locator("xpath=..").click();
  const options = fixture.getByRole("option");
  await expect(options).toHaveCount(2);
  // The first row opens active (link-blue fill, white text); hovering the
  // second changes nothing, ArrowDown moves the highlight.
  await expect(options.nth(0)).toHaveCSS("background-color", "rgb(18, 100, 163)");
  await options.nth(1).hover();
  await expect(options.nth(0)).toHaveCSS("background-color", "rgb(18, 100, 163)");
  await expect(options.nth(1)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await select.press("ArrowDown");
  await expect(options.nth(1)).toHaveCSS("background-color", "rgb(18, 100, 163)");
  await expect(select).toHaveAttribute(
    "aria-activedescendant",
    (await options.nth(1).getAttribute("id")) ?? "",
  );
  await select.press("Escape");
  await expect(fixture.getByRole("listbox")).toHaveCount(0);
});

test("overflow menu items fill link-blue on hover", async ({ page }) => {
  const fixture = page.locator('[data-fixture="overflow-light"]');
  await fixture.getByRole("button", { name: "More options" }).first().click();
  const items = fixture.getByRole("menuitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await items.nth(0).hover();
  await expect(items.nth(0)).toHaveCSS("background-color", "rgb(18, 100, 163)");
  await expect(items.nth(0)).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(items.nth(1)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("Escape");
  await expect(fixture.getByRole("menu")).toHaveCount(0);
});

test("icon and feedback buttons do not inherit the 56px text-button floor", async ({ page }) => {
  const fixture = page.locator('[data-fixture="context-actions-light"]');
  for (const name of ["Helpful", "Not helpful", "Delete"] as const) {
    const box = await fixture.getByRole("button", { name, exact: true }).boundingBox();
    expect(box, name).not.toBeNull();
    expect(box?.width, name).toBeLessThan(56);
  }
  const overflow = page
    .locator('[data-fixture="section-accessories-light"]')
    .getByRole("button", { name: "More options" });
  const overflowBox = await overflow.boundingBox();
  expect(overflowBox?.width).toBe(30);
  const open = page
    .locator('[data-fixture="section-accessories-light"]')
    .getByRole("button", { name: "Open", exact: true });
  const openBox = await open.boundingBox();
  expect(openBox?.width).toBe(56);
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

/** Tab to the target so `:focus-visible` rings render the way a user sees them. */
async function keyboardFocus(page: Page, target: Locator): Promise<void> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  for (let press = 0; press < 200; press += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }
  await target.focus();
}

/**
 * Popovers portal outside the Builder's renderer, so their goldens are the
 * union of the renderer and the popover on a flat surface (see
 * scripts/capture-builder.mjs); the harness shot is framed the same way. An
 * `open` that only expands content in place (agent toggle bars) has no
 * popover, and the renderer alone is the golden.
 */
for (const fixture of VISUAL_FIXTURES) {
  for (const popover of fixture.popovers ?? []) {
    test(`${fixture.id} opens ${popover.id}`, async ({ page }, testInfo) => {
      if (fixture.pendingParity !== undefined) {
        testInfo.fixme(true, `Pending parity: ${fixture.pendingParity}`);
      }
      const name = `${fixture.id}--open-${popover.id}.png`;
      const goldenPath = testInfo.snapshotPath(name);
      expect(existsSync(goldenPath), `Missing Builder golden: ${goldenPath}`).toBe(true);
      if (popover.viewport !== undefined) {
        // A viewport-sized dialog is compared at the Builder's viewport.
        await page.setViewportSize(popover.viewport);
      }
      const renderer = page.locator(`[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
      // Same framing as scripts/capture-harness.mjs: flat surface, neighbours
      // hidden, room for popovers past the start edge — installed before the
      // control opens so nothing moves under the pointer afterwards.
      await page.addStyleTag({
        content: [
          `.visual-suite { background: ${fixture.theme === "dark" ? "#1a1d21" : "#ffffff"} !important; }`,
          `.visual-fixture:not([data-fixture="${fixture.id}"]) { visibility: hidden; }`,
          ".visual-suite { padding-inline-start: 240px !important; }",
          `.visual-fixture[data-fixture="${fixture.id}"] { overflow: visible; }`,
        ].join("\n"),
      });
      await renderer.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
      });
      await page.mouse.move(0, 0);
      const target = renderer.locator(popover.selector).first();
      switch (popover.kind ?? "open") {
        case "open":
          await target.click();
          break;
        case "hover":
          await target.hover();
          // Tooltips arrive after Slack's hover delay; let them settle.
          await page.waitForTimeout(600);
          break;
        case "active":
          await target.hover();
          await page.mouse.down();
          break;
        case "focus":
          await keyboardFocus(page, target);
          break;
        default:
          throw new Error(`Unknown state kind ${String(popover.kind)}`);
      }
      if (popover.followUp !== undefined) {
        // A follow-up click, possibly inside what the first one opened.
        const follow = renderer.locator(popover.followUp.selector);
        const target =
          (await follow.count()) > 0
            ? follow.first()
            : page.locator(popover.followUp.selector).first();
        await target.click();
      }
      if (popover.type !== undefined) {
        await page.keyboard.type(popover.type);
      }
      const opened = renderer.locator("[data-popover], [data-dialog]").first();
      const hasPopover = (await opened.count()) > 0;
      if (hasPopover) {
        await expect(opened).toBeVisible();
      }
      // A dialog is centred in the viewport rather than anchored to the
      // renderer, so its golden is the dialog card alone — shot with the
      // pointer parked, as the capture tools do.
      const isDialog = hasPopover && (await opened.getAttribute("data-dialog")) !== null;
      if (isDialog) {
        await page.mouse.move(0, 0);
      }
      const boxes = (
        isDialog
          ? [await opened.boundingBox()]
          : hasPopover
            ? [await renderer.boundingBox(), await opened.boundingBox()]
            : [await renderer.boundingBox()]
      ).filter((box): box is NonNullable<typeof box> => box !== null);
      const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
      const x = Math.floor(Math.min(...boxes.map((box) => box.x)) + scroll.x);
      const y = Math.floor(Math.min(...boxes.map((box) => box.y)) + scroll.y);
      const right = Math.ceil(Math.max(...boxes.map((box) => box.x + box.width)) + scroll.x);
      const bottom = Math.ceil(Math.max(...boxes.map((box) => box.y + box.height)) + scroll.y);
      const shot = await page.screenshot({
        animations: "disabled",
        caret: "hide",
        clip: { x, y, width: right - x, height: bottom - y },
        fullPage: true,
        scale: "css",
      });
      expect(shot).toMatchSnapshot(name, {
        threshold: 0.2,
        ...(popover.maxDiffPixelRatio === undefined
          ? { maxDiffPixels: 0 }
          : { maxDiffPixelRatio: popover.maxDiffPixelRatio }),
      });
    });
  }
}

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
    // Centre the fixture: a fractional-height fixture flush with the viewport
    // edge would capture its last row as white instead of the surface.
    await renderer.evaluate((element) => {
      element.scrollIntoView({ block: "center" });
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
