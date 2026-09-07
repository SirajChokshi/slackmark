const STATE_KINDS = ["hover", "focus", "active", "open"];

async function keyboardFocus(page, target) {
  await target.evaluate((element) => {
    element.focus({ focusVisible: true });
  });
  if (
    await target.evaluate(
      (element) => element === document.activeElement && element.matches(":focus-visible"),
    )
  ) {
    return;
  }
  await page.keyboard.down("Shift");
  await page.keyboard.press("Tab");
  await page.keyboard.up("Shift");
  await page.keyboard.press("Tab");
  if (await target.evaluate((element) => element === document.activeElement)) {
    return;
  }
  process.stderr.write("warning: Tab never reached the focus target; using element.focus()\n");
  await target.focus();
}

async function parkPointerIfDialog(page, dialogSelector) {
  const dialog = page.locator(dialogSelector).first();
  try {
    await dialog.waitFor({ state: "visible", timeout: 2_000 });
  } catch {
    return;
  }
  await page.mouse.move(0, 0);
}

export async function applyState(page, renderer, state, dialogSelector) {
  if (state.kind === "type") {
    await page.keyboard.type(state.text);
    return async () => {};
  }
  const inRenderer = renderer.locator(state.selector);
  const target =
    (await inRenderer.count()) > 0 ? inRenderer.first() : page.locator(state.selector).first();
  await target.waitFor({ state: "visible", timeout: 10_000 });
  switch (state.kind) {
    case "hover":
      await target.hover();
      await page.waitForTimeout(600);
      return async () => {};
    case "focus":
      await keyboardFocus(page, target);
      return async () => {
        await target.blur();
      };
    case "active":
      await target.hover();
      await page.mouse.down();
      return async () => {
        await page.mouse.up();
      };
    case "open":
      await target.click();
      await parkPointerIfDialog(page, dialogSelector);
      return async () => {
        await page.keyboard.press("Escape");
      };
    default:
      throw new Error(`Unknown state kind ${state.kind}`);
  }
}

export async function unionClip(page, renderer, popoverLocator, dialogLocator) {
  const dialog = dialogLocator.first();
  const hasDialog = (await dialog.count()) > 0;
  const boxes = hasDialog ? [await dialog.boundingBox()] : [await renderer.boundingBox()];
  const popover = popoverLocator.first();
  if (!hasDialog && (await popover.count()) > 0) {
    boxes.push(await popover.boundingBox());
  }
  const present = boxes.filter((box) => box !== null);
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const x = Math.floor(Math.min(...present.map((box) => box.x)) + scroll.x);
  const y = Math.floor(Math.min(...present.map((box) => box.y)) + scroll.y);
  const right = Math.ceil(Math.max(...present.map((box) => box.x + box.width)) + scroll.x);
  const bottom = Math.ceil(Math.max(...present.map((box) => box.y + box.height)) + scroll.y);
  return { x, y, width: right - x, height: bottom - y };
}

export async function waitForImages(renderer) {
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
}

export function popoverStates(popover, selectorKey) {
  return [
    { kind: popover.kind ?? "open", selector: popover[selectorKey] },
    ...(popover.followUp === undefined
      ? []
      : [{ kind: "open", selector: popover.followUp[selectorKey] }]),
    ...(popover.type === undefined ? [] : [{ kind: "type", text: popover.type }]),
  ];
}

export function parseStateFlag(value) {
  const separator = value === undefined ? -1 : value.indexOf(":");
  if (value === undefined || separator <= 0) {
    throw new Error("--state expects <kind>:<selector>");
  }
  const kind = value.slice(0, separator);
  if (!STATE_KINDS.includes(kind)) {
    throw new Error(`Unknown --state kind ${kind}`);
  }
  return { kind, selector: value.slice(separator + 1) };
}
