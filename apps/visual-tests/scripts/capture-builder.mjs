// Harvests Block Kit Builder renders for the visual parity fixtures.
//
// Drives an already signed-in Chrome over CDP (Builder requires a Slack
// session; the operator signs in once in that window), loads each fixture
// payload through the Builder URL hash, toggles the theme, and screenshots
// `.p-block_kit_renderer` at deviceScaleFactor 1 — the same capture the
// goldens in test/visual/goldens were made with (see goldens/manifest.json).
// Alongside every PNG it writes a `.dom.json` computed-style dump of the
// preview subtree so measurements never have to be eyeballed off pixels.
//
// Usage (from apps/visual-tests):
//   node --experimental-strip-types scripts/capture-builder.mjs [options] [fixture-id ...]
//   BKB_CDP_URL=http://127.0.0.1:9222  BKB_OUT=captures/builder
//   BKB_TEAM=T0123456  (optional; defaults to the team in the open Builder tab)
//   BKB_TIMEZONE=America/Los_Angeles  (emulated in the Builder tab so
//     viewer-zone labels match playwright.config.ts; "system" disables it)
//
// Fixture ids may be full ids (`buttons-light`) or base ids (`buttons`, which
// expands to both themes). No arguments captures every fixture that carries
// no `pendingParity` note plus every fixture named in BKB_INCLUDE_PENDING=1.
//
// Options:
//   --json <file>            capture an ad-hoc payload instead of fixtures: a
//                            block array, `{ blocks }`, or a full modal/home view
//   --id <name>              output id for --json captures (default: file stem)
//   --theme light|dark|both  themes for --json captures (default: both)
//   --width <px>             renderer width for --json captures (default: 580)
//   --surface message|modal|home  surface for --json block arrays
//   --state <kind>:<selector>  hover | focus | active | open — applied inside the
//                            Builder preview before the screenshot; repeatable.
//                            Output ids get a `--<kind>` suffix.
//   --image-base <url>       rewrite remaining harness image origins
//                            (http://127.0.0.1:3011/img/) to <url> after the
//                            BUILDER_IMAGE_SOURCES table is applied
//
// Harness-served fixture images (HARNESS_IMAGE_ORIGIN) are rewritten to the
// public originals in BUILDER_IMAGE_SOURCES, because Slack's servers download
// every image URL before the preview mounts.

import { basename, extname } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import * as fixtures from "../src/visual-fixtures.ts";
import { dumpDom } from "./lib/dom-dump.mjs";

const { VISUAL_FIXTURES } = fixtures;
// The image table is exported by the fixture module once the goldens hub
// lands. Until then, map this branch's harness-served thai-food.png to the
// public original Slack's servers can fetch.
function optionalFixtureExport(name, fallback) {
  return name in fixtures ? Reflect.get(fixtures, name) : fallback;
}
const HARNESS_IMAGE_ORIGIN = optionalFixtureExport(
  "HARNESS_IMAGE_ORIGIN",
  "http://127.0.0.1:3011/img/",
);
const BUILDER_IMAGE_SOURCES = optionalFixtureExport("BUILDER_IMAGE_SOURCES", {
  "thai-food.png": "https://s3-media3.fl.yelpcdn.com/bphoto/c7ed05m9lC2EmA3Aruue7A/o.jpg",
});

const BUILDER_PATH = "/block-kit-builder/";
const RENDERER_SELECTOR = ".p-block_kit_renderer";
const THEME_TOGGLE_SELECTOR = "[data-qa='bkb-theme-toggle']";
// "There's an issue with your JSON: …" — shown instead of the preview.
const ERROR_BANNER_SELECTOR = ".c-alert--level_error";
const MOUNT_TIMEOUT_MS = 60_000;

class BuilderRejectedError extends Error {
  constructor(fixtureId, message) {
    super(`${fixtureId}: Builder rejected the payload: ${message}`);
    this.name = "BuilderRejectedError";
    this.fixtureId = fixtureId;
  }
}
// Viewport widths that give the Builder message column the fixture's renderer
// width (measured for the 2026-07-21 goldens; see goldens/manifest.json).
const VIEWPORT_BY_RENDERER_WIDTH = {
  380: { width: 1336, height: 1400 },
  400: { width: 1376, height: 1400 },
  // The Builder's modal view renders a 472px content column at this viewport.
  472: { width: 1800, height: 1400 },
  580: { width: 1800, height: 1400 },
  900: { width: 1800, height: 1400 },
};
const DEFAULT_RENDERER_WIDTH = 580;

const cdpUrl = process.env["BKB_CDP_URL"] ?? "http://127.0.0.1:9222";
const outDir = process.env["BKB_OUT"] ?? "captures/builder";
const includePending = process.env["BKB_INCLUDE_PENDING"] === "1";
// The harness pins this zone (playwright.config.ts); datetimepicker labels
// depend on the viewer's zone, so the Builder tab is emulated to match.
const timezoneId = process.env["BKB_TIMEZONE"] ?? "America/Los_Angeles";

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
      case "--state": {
        const value = next();
        const separator = value.indexOf(":");
        if (separator <= 0) {
          throw new Error(`--state expects <kind>:<selector>, got ${value}`);
        }
        const kind = value.slice(0, separator);
        if (!["hover", "focus", "active", "open"].includes(kind)) {
          throw new Error(`Unknown --state kind ${kind}`);
        }
        options.states.push({ kind, selector: value.slice(separator + 1) });
        break;
      }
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

/** Ad-hoc `--json` captures become synthetic fixtures with the same shape. */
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

// Goldens are message-surface captures (the harness renders every fixture at
// the 580px message column and the renderer does not branch on surface).
// BKB_SURFACE=fixture wraps modal/home fixtures in their view for reference
// captures of the Builder's surface-specific chrome.
const honorFixtureSurface = process.env["BKB_SURFACE"] === "fixture";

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
  // is unavailable. Tabbing from document start is trapped by Builder chrome.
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

/**
 * Applies one interaction state inside the Builder preview. `active` leaves the
 * mouse button down; the returned release function is awaited after the
 * screenshot so the pressed chrome is what gets captured.
 */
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
    case "active": {
      await target.hover();
      await page.mouse.down();
      return async () => {
        await page.mouse.up();
      };
    }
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

function builderUrl(base, payload) {
  return `${base}#${encodeURIComponent(JSON.stringify(payload))}`;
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

async function currentTheme(page) {
  // The Builder mirrors the active theme on <body> as sk-client-theme--{light,dark}.
  return page.evaluate(() =>
    document.body.classList.contains("sk-client-theme--dark") ? "dark" : "light",
  );
}

async function ensureTheme(page, theme) {
  if ((await currentTheme(page)) === theme) {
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

/**
 * Mentions resolve asynchronously: the Builder swaps in skeleton bars
 * (`c-missing_text`) and a "Private channel" chip until the workspace
 * answers, and the swap itself lands a beat after the first paint. Wait for
 * the skeletons to have been gone for a few consecutive polls; ids the
 * workspace cannot resolve keep them, so give up after a bounded wait.
 */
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

/** Slack portals menus, option lists and calendars into this container. */
const POPOVER_SELECTOR = ".c-popover__content";
/**
 * Slack's dialogs are viewport-centred: picker dialogs (multi-select summary
 * buttons) and the data table's full-screen view (a c-sk-modal).
 */
const DIALOG_SELECTOR = ".c-dialog__content, .ReactModal__Content:has(.c-sk-modal_header)";

/**
 * Bounding box covering the renderer and, when present, the popover it
 * opened — integer-aligned so the PNG compares pixel for pixel with the
 * harness capture of the same union.
 */
async function unionClip(page, renderer, popoverSelector, dialogSelector) {
  // A dialog is centred in the viewport, not anchored to the renderer, so
  // its golden is the dialog card alone.
  const dialog = page.locator(dialogSelector).first();
  const boxes =
    (await dialog.count()) > 0 ? [await dialog.boundingBox()] : [await renderer.boundingBox()];
  const popover = page.locator(popoverSelector).first();
  if (boxes.length === 1 && (await dialog.count()) === 0 && (await popover.count()) > 0) {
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

async function installCaptureCss(page) {
  await page.addStyleTag({
    content: [
      // Same capture conditions the goldens were made under.
      ".p-bkb_preview__app, .p-bkb_preview__app_icon { visibility: hidden; }",
      // Clicking into a block selects it in the editor, which draws a ring
      // and drop shadow around the block wrapper — Builder chrome, not Slack.
      "[class*='dragWrapper'] { box-shadow: none !important; }",
      // The block's drag handle sits in a sidebar left of the renderer, which
      // popover unions can reach.
      "[class*='blockSidebar'] { visibility: hidden !important; }",
      // Menus anchored at the renderer's end (a data table's More actions) run
      // under the JSON editor; the payload is already applied, so its gutter
      // and text can go.
      ".CodeMirror { visibility: hidden !important; }",
      ".p-block_kit_renderer *::-webkit-scrollbar { display: none; }",
      ".p-block_kit_renderer * { scrollbar-width: none; }",
      // Popover lists scroll too; headless Chrome (the harness and the
      // Playwright suite) never paints scrollbars, so hide the Builder's.
      ".c-popover__content *::-webkit-scrollbar { display: none; }",
      ".c-popover__content * { scrollbar-width: none; }",
      // Dialog picker lists and the full-screen table view scroll too; headed
      // Builder Chrome paints those bars while headless harness Chrome does not.
      ".c-dialog__content *::-webkit-scrollbar, .ReactModal__Content *::-webkit-scrollbar { display: none; }",
      ".c-dialog__content *, .ReactModal__Content * { scrollbar-width: none; }",
      // The modal preview body overflows its 640px card by a few pixels for
      // some payloads; its scrollbar would otherwise steal 8px of the 472px
      // column that the goldens are measured at.
      ".p-bkb_preview_modal__body::-webkit-scrollbar { display: none; }",
      ".p-bkb_preview_modal__body { scrollbar-width: none; }",
      "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }",
    ].join("\n"),
  });
}

/**
 * States to shoot for a fixture: the CLI `--state` list when given, otherwise
 * the closed render plus one `open` run per popover the fixture declares.
 */
function fixtureRuns(fixture) {
  if (options.states.length > 0) {
    return [
      {
        states: options.states,
        suffix: options.states.map((state) => `--${state.kind}`).join(""),
      },
    ];
  }
  return [
    { states: [], suffix: "" },
    ...(fixture.popovers ?? []).map((popover) => ({
      states: popoverStates(popover, "builderSelector"),
      suffix: `--open-${popover.id}`,
    })),
  ];
}

/**
 * The clicks (and typing) that reach a declared popover state: the opening
 * click, an optional follow-up click (`followUp`), and optional typed text.
 */
function popoverStates(popover, selectorKey) {
  return [
    { kind: "open", selector: popover[selectorKey] },
    ...(popover.followUp === undefined
      ? []
      : [{ kind: "open", selector: popover.followUp[selectorKey] }]),
    ...(popover.type === undefined ? [] : [{ kind: "type", text: popover.type }]),
  ];
}

async function captureFixture(page, base, fixture, run) {
  const rendererWidth = fixture.width ?? DEFAULT_RENDERER_WIDTH;
  // Calibrated widths come from the viewport (the Builder's own column
  // sizing); any other width is forced onto the renderer with CSS, like the
  // 900px chart goldens were.
  const viewport = VIEWPORT_BY_RENDERER_WIDTH[rendererWidth];
  const forceWidth = viewport === undefined || rendererWidth === 900;
  await page.setViewportSize(viewport ?? VIEWPORT_BY_RENDERER_WIDTH[DEFAULT_RENDERER_WIDTH]);
  const url = builderUrl(base, builderPayload(fixture));
  // Hash-only navigations do not remount the Builder editor; bounce through
  // about:blank so every fixture starts from a cold preview.
  await page.goto("about:blank");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const renderer = page.locator(RENDERER_SELECTOR).first();
  const errorBanner = page.locator(ERROR_BANNER_SELECTOR).first();
  // The Builder validates the payload before it mounts the preview; surface
  // its message instead of timing out on a preview that will never appear.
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
  await installCaptureCss(page);
  if (forceWidth) {
    // A forced width runs past the preview pane under the (hidden) JSON editor.
    await page.addStyleTag({
      content: [
        `.p-bkb_preview__content, .p-block_kit_renderer { width: ${String(rendererWidth)}px !important; max-width: ${String(rendererWidth)}px !important; }`,
      ].join("\n"),
    });
  }
  await page.evaluate(() => document.fonts.ready);
  await waitForMentions(page);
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
  // Charts and shimmer placeholders settle a beat after mount.
  await page.waitForTimeout(400);
  const box = await renderer.boundingBox();
  const observedWidth = box === null ? undefined : Math.round(box.width);
  if (observedWidth !== rendererWidth) {
    process.stderr.write(
      `warning: ${fixture.id} renderer width ${String(observedWidth)}px (wanted ${String(rendererWidth)}px)\n`,
    );
  }
  const releases = [];
  for (const state of run.states) {
    releases.push(await applyState(page, renderer, state));
  }
  const outputId = `${fixture.id}${run.suffix}`;
  const pngPath = `${outDir}/${outputId}.png`;
  const opened = run.states.some((state) => state.kind === "open");
  let popoverDom = null;
  if (opened) {
    // Menus and popovers portal outside the renderer: shoot the union of the
    // renderer and the popover, on a flat surface so only the blocks and the
    // popover differ from the harness (which paints the same surface).
    await page.addStyleTag({
      content: [
        `.p-bkb-content-dot-grid { background-image: none !important; background-color: ${fixture.theme === "dark" ? "#1a1d21" : "#ffffff"} !important; }`,
        "[class^='card_'], [class*=' card_'] { box-shadow: none !important; }",
      ].join("\n"),
    });
    await page.waitForTimeout(150);
    const clip = await unionClip(page, renderer, POPOVER_SELECTOR, DIALOG_SELECTOR);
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
    // The signed-in tab sits at /block-kit-builder/T…/builder; reuse that
    // path (BKB_TEAM overrides the workspace) so every capture stays in the
    // operator's session.
    const teamFromPath = current.pathname.slice(BUILDER_PATH.length).split("/")[0];
    const team = process.env["BKB_TEAM"] ?? (teamFromPath === "" ? undefined : teamFromPath);
    const base =
      team === undefined
        ? `${current.origin}${BUILDER_PATH}`
        : `${current.origin}${BUILDER_PATH}${team}/builder`;
    const rejected = [];
    for (const fixture of fixtures) {
      for (const run of fixtureRuns(fixture)) {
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
    // connectOverCDP: close() only disconnects; the operator's Chrome stays up.
    await browser.close();
  }
}

await main();
