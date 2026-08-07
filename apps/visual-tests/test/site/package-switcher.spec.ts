import { expect, test, type Locator, type Page } from "@playwright/test";

const MENU_SETTLE_MS = 150;
const PACKAGE_OPTION_HEIGHT_PX = 42.5;

async function activate(locator: Locator, useTouch: boolean): Promise<void> {
  if (useTouch) {
    await locator.tap();
    return;
  }
  await locator.click();
}

async function openPackageMenu(page: Page, useTouch: boolean): Promise<Locator> {
  const trigger = page.getByRole("button", { name: "Switch package", exact: true });
  const menu = page.getByRole("menu", { name: "Switch package", exact: true });

  await expect(trigger).toBeVisible();
  await expect
    .poll(
      async () => {
        if (await menu.isVisible()) {
          return true;
        }
        await activate(trigger, useTouch);
        return menu.isVisible();
      },
      { timeout: 10_000 },
    )
    .toBe(true);
  await page.waitForTimeout(MENU_SETTLE_MS);
  return menu;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/slackmark", { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
});

test("package options meet the rounded menu inner edges", async ({ page }, testInfo) => {
  const useTouch = testInfo.project.name.startsWith("mobile");
  const menu = await openPackageMenu(page, useTouch);
  const options = menu.getByRole("menuitem");
  const reactBlockKit = menu.getByRole("menuitem", {
    name: "react-blockkit 0.5.2",
    exact: true,
  });
  const slackmark = menu.getByRole("menuitem", {
    name: "slackmark 0.6.5",
    exact: true,
  });

  await expect(options).toHaveCount(2);
  await expect(reactBlockKit).toHaveAttribute("href", "/react-blockkit");
  await expect(slackmark).toHaveAttribute("href", "/slackmark");

  const metrics = await menu.evaluate((popup) => {
    const items = Array.from(popup.querySelectorAll<HTMLElement>("[role=menuitem]"));
    const first = items.at(0);
    const last = items.at(-1);
    if (first === undefined || last === undefined) {
      throw new Error("Expected package switcher options");
    }

    const popupBox = popup.getBoundingClientRect();
    const firstBox = first.getBoundingClientRect();
    const lastBox = last.getBoundingClientRect();
    const popupStyle = getComputedStyle(popup);
    const firstStyle = getComputedStyle(first);
    const lastStyle = getComputedStyle(last);

    return {
      bottomInset: popupBox.bottom - lastBox.bottom,
      firstHeight: firstBox.height,
      firstMargins: [firstStyle.marginTop, firstStyle.marginBottom],
      horizontalInsets: [
        firstBox.left - popupBox.left,
        popupBox.right - firstBox.right,
        lastBox.left - popupBox.left,
        popupBox.right - lastBox.right,
      ],
      lastHeight: lastBox.height,
      lastMargins: [lastStyle.marginTop, lastStyle.marginBottom],
      overflow: popupStyle.overflow,
      paddingBottom: popupStyle.paddingBottom,
      paddingTop: popupStyle.paddingTop,
      radius: popupStyle.borderRadius,
      topBorderWidth: Number.parseFloat(popupStyle.borderTopWidth),
      topInset: firstBox.top - popupBox.top,
      bottomBorderWidth: Number.parseFloat(popupStyle.borderBottomWidth),
      leftBorderWidth: Number.parseFloat(popupStyle.borderLeftWidth),
      rightBorderWidth: Number.parseFloat(popupStyle.borderRightWidth),
    };
  });

  expect(metrics.paddingTop).toBe("0px");
  expect(metrics.paddingBottom).toBe("0px");
  expect(metrics.topInset).toBeCloseTo(metrics.topBorderWidth);
  expect(metrics.bottomInset).toBeCloseTo(metrics.bottomBorderWidth);
  expect(metrics.horizontalInsets).toEqual([
    metrics.leftBorderWidth,
    metrics.rightBorderWidth,
    metrics.leftBorderWidth,
    metrics.rightBorderWidth,
  ]);
  expect(metrics.firstMargins).toEqual(["0px", "0px"]);
  expect(metrics.lastMargins).toEqual(["0px", "0px"]);
  expect(metrics.firstHeight).toBeCloseTo(PACKAGE_OPTION_HEIGHT_PX);
  expect(metrics.lastHeight).toBeCloseTo(PACKAGE_OPTION_HEIGHT_PX);
  expect(metrics.radius).toBe("12px");
  expect(metrics.overflow).toBe("hidden");

  await reactBlockKit.hover();
  await expect(reactBlockKit).toHaveCSS("background-color", "rgb(244, 244, 245)");
  await slackmark.hover();
  await expect(slackmark).toHaveCSS("background-color", "rgb(244, 244, 245)");
});

test("package menu keeps keyboard, outside-dismissal, and link behavior", async ({
  page,
}, testInfo) => {
  const useTouch = testInfo.project.name.startsWith("mobile");
  const trigger = page.getByRole("button", { name: "Switch package", exact: true });
  const menu = page.getByRole("menu", { name: "Switch package", exact: true });

  await openPackageMenu(page, useTouch);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "slackmark 0.6.5", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await openPackageMenu(page, useTouch);
  await activate(page.getByRole("heading", { name: "slackmark", exact: true }), useTouch);
  await expect(menu).toBeHidden();

  await openPackageMenu(page, useTouch);
  await activate(
    menu.getByRole("menuitem", { name: "react-blockkit 0.5.2", exact: true }),
    useTouch,
  );
  await expect(page).toHaveURL(/\/react-blockkit$/);
  await expect(menu).toBeHidden();
});
