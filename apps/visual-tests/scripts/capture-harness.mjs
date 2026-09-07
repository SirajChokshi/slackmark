// Screenshots the react-blockkit render of parity fixtures from the running
// harness (`pnpm --filter @slackmark/visual-tests dev`, port 3011) with the
// exact browser settings the Playwright suite uses, so the PNGs can be laid
// beside Builder captures from capture-builder.mjs and diffed with
// compare-captures.mjs — including fixtures that still carry `pendingParity`
// and therefore never produce a `-actual.png` in test-results.
//
// Usage (from apps/visual-tests):
//   node --experimental-strip-types scripts/capture-harness.mjs [--state <kind>:<selector>] [fixture-id ...]
//   BKB_HARNESS_URL=http://127.0.0.1:3011/visual  BKB_OUT=captures/harness
//
// `--state` mirrors capture-builder.mjs (hover | focus | active | open, scoped
// to the fixture's renderer root, repeatable, `--<kind>` output suffix) so a
// renderer state capture lines up with its Builder counterpart.

import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { VISUAL_FIXTURES } from "../src/visual-fixtures.ts";
import { dumpDom } from "./lib/dom-dump.mjs";

const harnessUrl = process.env["BKB_HARNESS_URL"] ?? "http://127.0.0.1:3011/visual";
const outDir = process.env["BKB_OUT"] ?? "captures/harness";

function parseArgs(argv) {
  const states = [];
  const ids = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--state") {
      const value = argv[index + 1];
      index += 1;
      const separator = value === undefined ? -1 : value.indexOf(":");
      if (value === undefined || separator <= 0) {
        throw new Error("--state expects <kind>:<selector>");
      }
      const kind = value.slice(0, separator);
      if (!["hover", "focus", "active", "open"].includes(kind)) {
        throw new Error(`Unknown --state kind ${kind}`);
      }
      states.push({ kind, selector: value.slice(separator + 1) });
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option ${arg}`);
    } else {
      ids.push(arg);
    }
  }
  return { ids, states };
}

const { ids: requested, states } = parseArgs(process.argv.slice(2));

/** Our dialogs (multi-select picker, confirm, data table view) are viewport-centred. */
const DIALOG_SELECTOR = "[data-dialog]";
const POPOVER_SELECTOR = "[data-popover]";

/** Keyboard focus so `:focus-visible` rings render the way a user sees them. */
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
  // Tab onto the target from the previous stop when FocusOptions.focusVisible
  // is unavailable. Starting from document start cannot reach later fixtures
  // on the shared harness page.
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

async function waitForFixtureImages(renderer) {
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

async function waitVisible(locator, timeout) {
  try {
    await locator.waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}

/** Park the pointer once a dialog has mounted, so the shot has no opener hover. */
async function parkPointerIfDialog(page) {
  const dialog = page.locator(DIALOG_SELECTOR).first();
  const popover = page.locator(POPOVER_SELECTOR).first();
  await Promise.race([waitVisible(dialog, 5_000), waitVisible(popover, 5_000)]);
  if (await dialog.isVisible().catch(() => false)) {
    await page.mouse.move(0, 0);
  }
}

/** Integer-aligned box covering the renderer and, when open, its popover. */
async function unionClip(page, renderer, popoverSelector, dialogSelector) {
  // A dialog is centred in the viewport, not anchored to the renderer, so
  // its golden is the dialog card alone.
  const dialog = renderer.locator(dialogSelector).first();
  const boxes =
    (await dialog.count()) > 0 ? [await dialog.boundingBox()] : [await renderer.boundingBox()];
  const popover = renderer.locator(popoverSelector).first();
  if ((await dialog.count()) === 0 && (await popover.count()) > 0) {
    boxes.push(await popover.boundingBox());
  }
  const present = boxes.filter((box) => box !== null);
  // Bounding boxes are viewport-relative; a full-page clip wants document
  // coordinates.
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const x = Math.floor(Math.min(...present.map((box) => box.x)) + scroll.x);
  const y = Math.floor(Math.min(...present.map((box) => box.y)) + scroll.y);
  const right = Math.ceil(Math.max(...present.map((box) => box.x + box.width)) + scroll.x);
  const bottom = Math.ceil(Math.max(...present.map((box) => box.y + box.height)) + scroll.y);
  return { x, y, width: right - x, height: bottom - y };
}

async function applyState(page, renderer, state) {
  // Popovers portal outside the renderer, so a selector that misses inside it
  // is retried against the whole page (an earlier `open` state may have put
  // the target there).
  if (state.kind === "type") {
    // Text typed into whatever the previous state focused.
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
      return async () => {};
    case "focus": {
      // Keyboard focus, so :focus-visible rings render the way a user sees them.
      await keyboardFocus(page, target);
      return async () => {
        await target.blur();
      };
    }
    case "active":
      await target.hover();
      await page.mouse.down();
      return async () => {
        await page.mouse.up();
      };
    case "open":
      await target.click();
      // A dialog covers the pointer's spot; park the pointer so the shot has
      // no incidental hover under it. Popovers keep it (their hover is data).
      await parkPointerIfDialog(page);
      return async () => {
        await page.keyboard.press("Escape");
      };
    default:
      throw new Error(`Unknown state kind ${state.kind}`);
  }
}

/** The clicks (and typing) that reach a declared popover state. */
function popoverStates(popover) {
  return [
    { kind: "open", selector: popover.selector },
    ...(popover.followUp === undefined
      ? []
      : [{ kind: "open", selector: popover.followUp.selector }]),
    ...(popover.type === undefined ? [] : [{ kind: "type", text: popover.type }]),
  ];
}

const DEFAULT_VIEWPORT = { width: 1200, height: 900 };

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
      viewport: DEFAULT_VIEWPORT,
    });
    const page = await context.newPage();
    await page.goto(harnessUrl);
    await page.locator("[data-visual-ready='true']").waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const fixture of fixtures) {
      const renderer = page.locator(`[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
      await waitForFixtureImages(renderer);
      // Centre the fixture so a fractional last row is still inside the
      // viewport (an element flush with the viewport edge captures that row
      // as white) — before any state is applied, since scrolling afterwards
      // would move a hovered element out from under the pointer.
      await renderer.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
      });
      // The CLI `--state` list, or the closed render plus one `open` run per
      // popover the fixture declares (mirroring capture-builder.mjs).
      const runs =
        states.length > 0
          ? [{ states, suffix: states.map((state) => `--${state.kind}`).join("") }]
          : [
              { states: [], suffix: "" },
              ...(fixture.popovers ?? []).map((popover) => ({
                states: popoverStates(popover),
                suffix: `--open-${popover.id}`,
                viewport: popover.viewport,
              })),
            ];
      for (const [runIndex, run] of runs.entries()) {
        // Reset every run so a previous popover's custom viewport cannot leak
        // into a later fixture's closed capture.
        await page.setViewportSize(run.viewport ?? DEFAULT_VIEWPORT);
        if (runIndex > 0 && run.states.length > 0) {
          // Each interaction run starts from a fresh page, as in the Builder:
          // a previous run's page, filter or sort must not leak into this one.
          await page.goto(harnessUrl);
          await page.locator("[data-visual-ready='true']").waitFor();
          await page.evaluate(() => document.fonts.ready);
          await waitForFixtureImages(renderer);
        }
        const opened = run.states.some((state) => state.kind === "open");
        // Match the Builder capture: the union of the renderer and its popover
        // on a flat surface, with the neighbouring fixtures out of the way.
        // Installed before the states so the layout does not move under a
        // hovered element afterwards.
        const surface = fixture.theme === "dark" ? "#1a1d21" : "#ffffff";
        const style = opened
          ? await page.addStyleTag({
              content: [
                `.visual-suite { background: ${surface} !important; }`,
                `.visual-fixture:not([data-fixture="${fixture.id}"]) { visibility: hidden; }`,
                // Popovers may reach past the fixture's start edge (the calendar
                // right-aligns to a 220px field); give them room like the
                // Builder's canvas does.
                ".visual-suite { padding-inline-start: 240px !important; }",
                `.visual-fixture[data-fixture="${fixture.id}"] { overflow: visible; }`,
              ].join("\n"),
            })
          : null;
        if (opened) {
          await renderer.evaluate((element) => {
            element.scrollIntoView({ block: "center" });
          });
        }
        const releases = [];
        for (const state of run.states) {
          releases.push(await applyState(page, renderer, state));
        }
        const outputId = `${fixture.id}${run.suffix}`;
        const path = `${outDir}/${outputId}.png`;
        if (opened) {
          const clip = await unionClip(page, renderer, POPOVER_SELECTOR, DIALOG_SELECTOR);
          await page.screenshot({
            path,
            animations: "disabled",
            caret: "hide",
            clip,
            fullPage: true,
            scale: "css",
          });
          await page.screenshot({ path: `${outDir}/${outputId}.page.png`, animations: "disabled" });
        } else {
          await renderer.screenshot({ path, animations: "disabled", caret: "hide", scale: "css" });
        }
        const dom = await dumpDom(page, `[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
        for (const release of releases.toReversed()) {
          await release();
        }
        if (style !== null) {
          await style.evaluate((element) => {
            element.remove();
          });
        }
        await writeFile(
          `${outDir}/${outputId}.dom.json`,
          JSON.stringify(
            {
              fixture: fixture.id,
              states: run.states,
              theme: fixture.theme,
              capturedAt: new Date().toISOString(),
              ...dom,
            },
            null,
            2,
          ),
        );
        const box = await renderer.boundingBox();
        process.stdout.write(
          `${outputId}: ${String(box === null ? "?" : Math.round(box.width))}x${String(
            box === null ? "?" : Math.round(box.height),
          )} -> ${path}\n`,
        );
      }
    }
  } finally {
    await browser.close();
  }
}

await main();
