import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { VISUAL_FIXTURES } from "../src/visual-fixtures.ts";
import {
  applyState,
  parseStateFlag,
  popoverStates,
  unionClip,
  waitForImages,
} from "./lib/capture.mjs";
import { dumpDom } from "./lib/dom-dump.mjs";

const harnessUrl = process.env["BKB_HARNESS_URL"] ?? "http://127.0.0.1:3011/visual";
const outDir = process.env["BKB_OUT"] ?? "captures/harness";
const DIALOG_SELECTOR = "[data-dialog]";
const POPOVER_SELECTOR = "[data-popover]";
const DEFAULT_VIEWPORT = { width: 1200, height: 900 };

function parseArgs(argv) {
  const states = [];
  const ids = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--state") {
      states.push(parseStateFlag(argv[index + 1]));
      index += 1;
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option ${arg}`);
    } else {
      ids.push(arg);
    }
  }
  return { ids, states };
}

const { ids: requested, states } = parseArgs(process.argv.slice(2));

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

async function ready(page, renderer) {
  await page.locator("[data-visual-ready='true']").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await waitForImages(renderer);
}

async function main() {
  const fixtures = selectFixtures();
  await mkdir(outDir, { recursive: true });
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
    for (const fixture of fixtures) {
      const renderer = page.locator(`[data-fixture="${fixture.id}"] > [data-block-kit-root]`);
      await ready(page, renderer);
      const runs =
        states.length > 0
          ? [{ states, suffix: states.map((state) => `--${state.kind}`).join("") }]
          : [
              { states: [], suffix: "" },
              ...(fixture.popovers ?? []).map((popover) => ({
                states: popoverStates(popover, "selector"),
                suffix: `--open-${popover.id}`,
                viewport: popover.viewport,
              })),
            ];
      for (const [runIndex, run] of runs.entries()) {
        await page.setViewportSize(run.viewport ?? DEFAULT_VIEWPORT);
        if (runIndex > 0 && run.states.length > 0) {
          await page.goto(harnessUrl);
          await ready(page, renderer);
        }
        const opened = run.states.some((state) => state.kind === "open");
        const surface = fixture.theme === "dark" ? "#1a1d21" : "#ffffff";
        const style = opened
          ? await page.addStyleTag({
              content: [
                `.visual-suite { background: ${surface} !important; }`,
                `.visual-fixture:not([data-fixture="${fixture.id}"]) { visibility: hidden; }`,
                ".visual-suite { padding-inline-start: 240px !important; }",
                `.visual-fixture[data-fixture="${fixture.id}"] { overflow: visible; }`,
              ].join("\n"),
            })
          : null;
        await renderer.evaluate((element) => {
          element.scrollIntoView({ block: "center" });
        });
        await page.mouse.move(0, 0);
        const releases = [];
        for (const state of run.states) {
          releases.push(await applyState(page, renderer, state, DIALOG_SELECTOR));
        }
        const outputId = `${fixture.id}${run.suffix}`;
        const path = `${outDir}/${outputId}.png`;
        if (opened) {
          const clip = await unionClip(
            page,
            renderer,
            renderer.locator(POPOVER_SELECTOR),
            renderer.locator(DIALOG_SELECTOR),
          );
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
