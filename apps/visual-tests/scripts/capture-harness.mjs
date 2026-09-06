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

const MAX_TAB_PRESSES = 200;

/** Tabs through the page until `target` owns focus (falls back to element.focus()). */
async function keyboardFocus(page, target) {
  await page.evaluate(() => {
    document.activeElement?.blur?.();
  });
  for (let press = 0; press < MAX_TAB_PRESSES; press += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }
  process.stderr.write("warning: Tab never reached the focus target; using element.focus()\n");
  await target.focus();
}

async function applyState(page, renderer, state) {
  const target = renderer.locator(state.selector).first();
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
      return async () => {
        await page.keyboard.press("Escape");
      };
    default:
      throw new Error(`Unknown state kind ${state.kind}`);
  }
}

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
      // Centre the fixture so a fractional last row is still inside the
      // viewport (an element flush with the viewport edge captures that row
      // as white) — before any state is applied, since scrolling afterwards
      // would move a hovered element out from under the pointer.
      await renderer.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
      });
      const releases = [];
      for (const state of states) {
        releases.push(await applyState(page, renderer, state));
      }
      const outputId = `${fixture.id}${states.map((state) => `--${state.kind}`).join("")}`;
      const path = `${outDir}/${outputId}.png`;
      await renderer.screenshot({ path, animations: "disabled", caret: "hide", scale: "css" });
      if (states.some((state) => state.kind === "open")) {
        await page.screenshot({ path: `${outDir}/${outputId}.page.png`, animations: "disabled" });
      }
      const dom = await dumpDom(page, `[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
      for (const release of releases.toReversed()) {
        await release();
      }
      await writeFile(
        `${outDir}/${outputId}.dom.json`,
        JSON.stringify(
          {
            fixture: fixture.id,
            states,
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
  } finally {
    await browser.close();
  }
}

await main();
