import { basename, extname } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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

const HARNESS_IMAGE_ORIGIN = "http://127.0.0.1:3011/img/";
const BUILDER_IMAGE_SOURCES = {
  "thai-food.png": "https://s3-media3.fl.yelpcdn.com/bphoto/c7ed05m9lC2EmA3Aruue7A/o.jpg",
};

const BUILDER_PATH = "/block-kit-builder/";
const RENDERER_SELECTOR = ".p-block_kit_renderer";
const THEME_TOGGLE_SELECTOR = "[data-qa='bkb-theme-toggle']";
const ERROR_BANNER_SELECTOR = ".c-alert--level_error";
const POPOVER_SELECTOR = ".c-popover__content";
const DIALOG_SELECTOR = ".c-dialog__content, .ReactModal__Content:has(.c-sk-modal_header)";
const MOUNT_TIMEOUT_MS = 60_000;
const VIEWPORT_BY_RENDERER_WIDTH = {
  380: { width: 1336, height: 1400 },
  400: { width: 1376, height: 1400 },
  472: { width: 1800, height: 1400 },
  580: { width: 1800, height: 1400 },
  900: { width: 1800, height: 1400 },
};
const DEFAULT_RENDERER_WIDTH = 580;
const CAPTURE_CSS = [
  ".p-bkb_preview__app, .p-bkb_preview__app_icon { visibility: hidden; }",
  "[class*='dragWrapper'] { box-shadow: none !important; }",
  "[class*='blockSidebar'] { visibility: hidden !important; }",
  ".CodeMirror { visibility: hidden !important; }",
  ".p-block_kit_renderer *::-webkit-scrollbar { display: none; }",
  ".p-block_kit_renderer * { scrollbar-width: none; }",
  ".c-popover__content *::-webkit-scrollbar { display: none; }",
  ".c-popover__content * { scrollbar-width: none; }",
  ".c-dialog__content *::-webkit-scrollbar, .ReactModal__Content *::-webkit-scrollbar { display: none; }",
  ".c-dialog__content *, .ReactModal__Content * { scrollbar-width: none; }",
  ".p-bkb_preview_modal__body::-webkit-scrollbar { display: none; }",
  ".p-bkb_preview_modal__body { scrollbar-width: none; }",
  "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }",
].join("\n");

const cdpUrl = process.env["BKB_CDP_URL"] ?? "http://127.0.0.1:9222";
const outDir = process.env["BKB_OUT"] ?? "captures/builder";
const includePending = process.env["BKB_INCLUDE_PENDING"] === "1";
const timezoneId = process.env["BKB_TIMEZONE"] ?? "America/Los_Angeles";
const honorFixtureSurface = process.env["BKB_SURFACE"] === "fixture";

class BuilderRejectedError extends Error {
  constructor(fixtureId, message) {
    super(`${fixtureId}: Builder rejected the payload: ${message}`);
    this.name = "BuilderRejectedError";
    this.fixtureId = fixtureId;
  }
}

function parseArgs(argv) {
  const options = {
    id: undefined,
    imageBase: undefined,
    json: undefined,
    states: [],
    surface: "message",
    theme: "both",
    width: DEFAULT_RENDERER_WIDTH,
  };
  const ids = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error(`${arg} needs a value`);
      }
      index += 1;
      return value;
    };
    switch (arg) {
      case "--json":
        options.json = next();
        break;
      case "--id":
        options.id = next();
        break;
      case "--theme":
        options.theme = next();
        break;
      case "--width":
        options.width = Number(next());
        break;
      case "--surface":
        options.surface = next();
        break;
      case "--image-base":
        options.imageBase = next();
        break;
      case "--state":
        options.states.push(parseStateFlag(next()));
        break;
      default:
        if (arg.startsWith("--")) {
          throw new Error(`Unknown option ${arg}`);
        }
        ids.push(arg);
    }
  }
  return { ids, options };
}

const { ids: requested, options } = parseArgs(process.argv.slice(2));

function selectFixtures() {
  if (requested.length === 0) {
    return VISUAL_FIXTURES.filter(
      (fixture) => includePending || fixture.pendingParity === undefined,
    );
  }
  const wanted = new Set(requested);
  const selected = VISUAL_FIXTURES.filter(
    (fixture) => wanted.has(fixture.id) || wanted.has(fixture.id.replace(/-(light|dark)$/, "")),
  );
  const found = new Set(
    selected.flatMap((fixture) => [fixture.id, fixture.id.replace(/-(light|dark)$/, "")]),
  );
  for (const id of requested) {
    if (!found.has(id)) {
      throw new Error(`Unknown fixture id: ${id}`);
    }
  }
  return selected;
}

async function adHocFixtures() {
  const raw = JSON.parse(await readFile(options.json, "utf8"));
  const id = options.id ?? basename(options.json, extname(options.json));
  const themes = options.theme === "both" ? ["light", "dark"] : [options.theme];
  const isView = !Array.isArray(raw) && (raw.type === "modal" || raw.type === "home");
  return themes.map((theme) => ({
    builderView: undefined,
    data: isView ? raw : Array.isArray(raw) ? { blocks: raw } : raw,
    id: `${id}-${theme}`,
    pendingParity: undefined,
    surface: isView ? raw.type : options.surface,
    theme,
    title: id,
    view: isView ? raw : undefined,
    width: options.width,
  }));
}

function rewriteImages(value) {
  let json = JSON.stringify(value);
  for (const [file, publicUrl] of Object.entries(BUILDER_IMAGE_SOURCES)) {
    json = json.replaceAll(`${HARNESS_IMAGE_ORIGIN}${file}`, publicUrl);
  }
  if (options.imageBase !== undefined) {
    json = json.replaceAll(HARNESS_IMAGE_ORIGIN, options.imageBase);
  }
  if (json.includes(HARNESS_IMAGE_ORIGIN)) {
    throw new Error(
      `payload still references ${HARNESS_IMAGE_ORIGIN}; add the image to BUILDER_IMAGE_SOURCES or pass --image-base`,
    );
  }
  return JSON.parse(json);
}

function builderPayload(fixture) {
  if (fixture.view !== undefined) {
    return rewriteImages(fixture.view);
  }
  const data = fixture.data;
  const blocks = rewriteImages(
    Array.isArray(data) ? data : typeof data === "string" ? JSON.parse(data).blocks : data.blocks,
  );
  const view = fixture.builderView ?? (honorFixtureSurface ? fixture.surface : "message");
  if (view === "modal") {
    return {
      type: "modal",
      title: { type: "plain_text", text: "Preview" },
      blocks,
    };
  }
  if (view === "home") {
    return { type: "home", blocks };
  }
  return { blocks };
}

async function findBuilderPage(browser) {
  for (const context of browser.contexts()) {
    for (const page of context.pages()) {
      if (page.url().includes("slack.com")) {
        return page;
      }
    }
  }
  throw new Error(`No slack.com tab found in the CDP browser at ${cdpUrl}`);
}

async function ensureTheme(page, theme) {
  const current = await page.evaluate(() =>
    document.body.classList.contains("sk-client-theme--dark") ? "dark" : "light",
  );
  if (current === theme) {
    return;
  }
  const toggle = page.locator(THEME_TOGGLE_SELECTOR);
  if ((await toggle.count()) === 0) {
    throw new Error(`Theme toggle ${THEME_TOGGLE_SELECTOR} not found in the Builder`);
  }
  await toggle.first().click();
  await page.waitForFunction(
    (wanted) =>
      (document.body.classList.contains("sk-client-theme--dark") ? "dark" : "light") === wanted,
    theme,
    { timeout: 10_000 },
  );
}

async function waitForMentions(page) {
  const deadline = Date.now() + 10_000;
  let quiet = 0;
  while (Date.now() < deadline && quiet < 4) {
    const pending = await page.evaluate(
      () =>
        document.querySelectorAll(
          ".p-block_kit_renderer .c-missing_text, .p-block_kit_renderer .c-missing_channel--private",
        ).length,
    );
    quiet = pending === 0 ? quiet + 1 : 0;
    await page.waitForTimeout(150);
  }
}

async function captureFixture(page, base, fixture, run) {
  const rendererWidth = fixture.width ?? DEFAULT_RENDERER_WIDTH;
  const viewport = VIEWPORT_BY_RENDERER_WIDTH[rendererWidth];
  const forceWidth = viewport === undefined || rendererWidth === 900;
  await page.setViewportSize(viewport ?? VIEWPORT_BY_RENDERER_WIDTH[DEFAULT_RENDERER_WIDTH]);
  const url = `${base}#${encodeURIComponent(JSON.stringify(builderPayload(fixture)))}`;
  await page.goto("about:blank");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const renderer = page.locator(RENDERER_SELECTOR).first();
  const errorBanner = page.locator(ERROR_BANNER_SELECTOR).first();
  let mountTimedOut = false;
  try {
    await Promise.race([
      renderer.waitFor({ state: "visible", timeout: MOUNT_TIMEOUT_MS }),
      errorBanner.waitFor({ state: "visible", timeout: MOUNT_TIMEOUT_MS }),
    ]);
  } catch {
    mountTimedOut = true;
  }
  if (mountTimedOut || (await renderer.count()) === 0) {
    const bannerText = (await errorBanner.count()) > 0 ? await errorBanner.textContent() : null;
    const previewText = await page
      .locator("[data-qa='bkb-preview']")
      .first()
      .innerText()
      .catch(() => "");
    const message =
      bannerText?.trim() ??
      `preview never mounted; preview text: ${previewText.replaceAll(/\s+/g, " ").trim().slice(0, 300)}`;
    await page.screenshot({ path: `${outDir}/${fixture.id}.error.png` });
    await writeFile(
      `${outDir}/${fixture.id}.error.json`,
      JSON.stringify({ fixture: fixture.id, builderUrl: url, error: message }, null, 2),
    );
    throw new BuilderRejectedError(fixture.id, message);
  }
  await ensureTheme(page, fixture.theme);
  await page.addStyleTag({ content: CAPTURE_CSS });
  if (forceWidth) {
    await page.addStyleTag({
      content: `.p-bkb_preview__content, .p-block_kit_renderer { width: ${String(rendererWidth)}px !important; max-width: ${String(rendererWidth)}px !important; }`,
    });
  }
  await page.evaluate(() => document.fonts.ready);
  await waitForMentions(page);
  await waitForImages(renderer);
  await page.waitForTimeout(400);
  const box = await renderer.boundingBox();
  const observedWidth = box === null ? undefined : Math.round(box.width);
  if (observedWidth !== rendererWidth) {
    process.stderr.write(
      `warning: ${fixture.id} renderer width ${String(observedWidth)}px (wanted ${String(rendererWidth)}px)\n`,
    );
  }
  await page.mouse.move(0, 0);
  const releases = [];
  for (const state of run.states) {
    releases.push(await applyState(page, renderer, state, DIALOG_SELECTOR));
  }
  const outputId = `${fixture.id}${run.suffix}`;
  const pngPath = `${outDir}/${outputId}.png`;
  const opened = run.states.some((state) => state.kind === "open");
  let popoverDom = null;
  if (opened) {
    await page.addStyleTag({
      content: [
        `.p-bkb-content-dot-grid { background-image: none !important; background-color: ${fixture.theme === "dark" ? "#1a1d21" : "#ffffff"} !important; }`,
        "[class^='card_'], [class*=' card_'] { box-shadow: none !important; }",
      ].join("\n"),
    });
    await page.waitForTimeout(150);
    const clip = await unionClip(
      page,
      renderer,
      page.locator(POPOVER_SELECTOR),
      page.locator(DIALOG_SELECTOR),
    );
    await page.screenshot({
      path: pngPath,
      animations: "disabled",
      caret: "hide",
      clip,
      fullPage: true,
      scale: "css",
    });
    await page.screenshot({ path: `${outDir}/${outputId}.page.png`, animations: "disabled" });
    popoverDom =
      (await page.locator(DIALOG_SELECTOR).count()) > 0
        ? await dumpDom(page, DIALOG_SELECTOR)
        : await dumpDom(page, POPOVER_SELECTOR);
  } else {
    await renderer.screenshot({
      path: pngPath,
      animations: "disabled",
      caret: "hide",
      scale: "css",
    });
  }
  const dom = await dumpDom(page, RENDERER_SELECTOR);
  for (const release of releases.toReversed()) {
    await release();
  }
  await writeFile(
    `${outDir}/${outputId}.dom.json`,
    JSON.stringify(
      {
        fixture: fixture.id,
        states: run.states,
        surface: fixture.surface,
        theme: fixture.theme,
        rendererWidth,
        observedWidth,
        builderUrl: url,
        payload: builderPayload(fixture),
        popover: popoverDom,
        capturedAt: new Date().toISOString(),
        userAgent: await page.evaluate(() => navigator.userAgent),
        ...dom,
      },
      null,
      2,
    ),
  );
  return {
    id: outputId,
    width: observedWidth,
    height: box === null ? undefined : Math.round(box.height),
  };
}

async function main() {
  const fixtures = options.json === undefined ? selectFixtures() : await adHocFixtures();
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.connectOverCDP(cdpUrl);
  try {
    const page = await findBuilderPage(browser);
    if (timezoneId !== "system") {
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setTimezoneOverride", { timezoneId });
    }
    const current = new URL(page.url());
    if (!current.pathname.startsWith(BUILDER_PATH)) {
      throw new Error(
        `The Slack tab is at ${current.pathname}; sign in and open ${BUILDER_PATH} first`,
      );
    }
    const teamFromPath = current.pathname.slice(BUILDER_PATH.length).split("/")[0];
    const team = process.env["BKB_TEAM"] ?? (teamFromPath === "" ? undefined : teamFromPath);
    const base =
      team === undefined
        ? `${current.origin}${BUILDER_PATH}`
        : `${current.origin}${BUILDER_PATH}${team}/builder`;
    const rejected = [];
    for (const fixture of fixtures) {
      const runs =
        options.states.length > 0
          ? [
              {
                states: options.states,
                suffix: options.states.map((state) => `--${state.kind}`).join(""),
              },
            ]
          : [
              { states: [], suffix: "" },
              ...(fixture.popovers ?? []).map((popover) => ({
                states: popoverStates(popover, "builderSelector"),
                suffix: `--open-${popover.id}`,
              })),
            ];
      for (const run of runs) {
        try {
          const result = await captureFixture(page, base, fixture, run);
          process.stdout.write(
            `${result.id}: ${String(result.width)}x${String(result.height)} -> ${outDir}/${result.id}.png\n`,
          );
        } catch (error) {
          if (!(error instanceof BuilderRejectedError)) {
            throw error;
          }
          rejected.push(error.message);
          process.stderr.write(`${error.message}\n`);
        }
      }
    }
    if (rejected.length > 0) {
      process.stderr.write(`${String(rejected.length)} payload(s) rejected by the Builder\n`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

await main();
