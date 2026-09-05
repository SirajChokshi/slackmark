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
//   node --experimental-strip-types scripts/capture-builder.mjs [fixture-id ...]
//   BKB_CDP_URL=http://127.0.0.1:9222  BKB_OUT=test-results/builder
//   BKB_TEAM=T0123456  (optional; defaults to the team in the open Builder tab)
//
// Fixture ids may be full ids (`buttons-light`) or base ids (`buttons`, which
// expands to both themes). No arguments captures every fixture that carries
// no `pendingParity` note plus every fixture named in BKB_INCLUDE_PENDING=1.

import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { VISUAL_FIXTURES } from "../src/visual-fixtures.ts";

const BUILDER_PATH = "/block-kit-builder/";
const RENDERER_SELECTOR = ".p-block_kit_renderer";
const THEME_TOGGLE_SELECTOR = "[data-qa='bkb-theme-toggle']";
// Viewport widths that give the Builder message column the fixture's renderer
// width (measured for the 2026-07-21 goldens; see goldens/manifest.json).
const VIEWPORT_BY_RENDERER_WIDTH = {
  380: { width: 1336, height: 1400 },
  400: { width: 1376, height: 1400 },
  580: { width: 1800, height: 1400 },
  900: { width: 1800, height: 1400 },
};
const DEFAULT_RENDERER_WIDTH = 580;
// Computed properties recorded for every element of the preview subtree.
const RECORDED_STYLES = [
  "display",
  "position",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "gap",
  "rowGap",
  "columnGap",
  "gridTemplateColumns",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderTopStyle",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
  "boxShadow",
  "backgroundColor",
  "backgroundImage",
  "color",
  "fill",
  "stroke",
  "opacity",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "letterSpacing",
  "textAlign",
  "textDecorationLine",
  "textOverflow",
  "whiteSpace",
  "overflowX",
  "overflowY",
  "verticalAlign",
  "cursor",
  "outlineWidth",
  "outlineColor",
  "outlineStyle",
];
const MAX_DOM_NODES = 4000;

const cdpUrl = process.env["BKB_CDP_URL"] ?? "http://127.0.0.1:9222";
const outDir = process.env["BKB_OUT"] ?? "test-results/builder";
const includePending = process.env["BKB_INCLUDE_PENDING"] === "1";
const requested = process.argv.slice(2);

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

function builderPayload(fixture) {
  const data = fixture.data;
  const blocks = Array.isArray(data)
    ? data
    : typeof data === "string"
      ? JSON.parse(data).blocks
      : data.blocks;
  if (fixture.surface === "modal") {
    return {
      type: "modal",
      title: { type: "plain_text", text: "Preview" },
      blocks,
    };
  }
  if (fixture.surface === "home") {
    return { type: "home", blocks };
  }
  return { blocks };
}

function builderUrl(origin, team, payload) {
  const base = team === undefined ? `${origin}${BUILDER_PATH}` : `${origin}${BUILDER_PATH}${team}`;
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
  // The Builder mirrors its theme on the document; fall back to the canvas
  // luminance when that attribute is absent so the check never guesses.
  return page.evaluate(() => {
    const attr =
      document.documentElement.dataset["theme"] ??
      document.body.dataset["theme"] ??
      (document.documentElement.classList.contains("sk_dark_theme") ? "dark" : undefined);
    if (attr === "dark" || attr === "light") {
      return attr;
    }
    const renderer = document.querySelector(".p-block_kit_renderer");
    const target = renderer?.closest(".p-bkb_preview__message") ?? document.body;
    const rgb = getComputedStyle(target).color.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
    // Light preview text is near-black, dark preview text is near-white.
    return rgb[0] > 128 ? "dark" : "light";
  });
}

async function ensureTheme(page, theme) {
  const observed = await currentTheme(page);
  if (observed === theme) {
    return;
  }
  const toggle = page.locator(THEME_TOGGLE_SELECTOR);
  if ((await toggle.count()) === 0) {
    throw new Error(`Theme toggle ${THEME_TOGGLE_SELECTOR} not found in the Builder`);
  }
  await toggle.first().click();
  await page.waitForFunction(
    (wanted) => {
      const renderer = document.querySelector(".p-block_kit_renderer");
      const target = renderer?.closest(".p-bkb_preview__message") ?? document.body;
      const rgb = getComputedStyle(target).color.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
      return (rgb[0] > 128 ? "dark" : "light") === wanted;
    },
    theme,
    { timeout: 10_000 },
  );
}

async function installCaptureCss(page) {
  await page.addStyleTag({
    content: [
      // Same capture conditions the goldens were made under.
      ".p-bkb_preview__app { visibility: hidden; }",
      ".p-block_kit_renderer *::-webkit-scrollbar { display: none; }",
      ".p-block_kit_renderer * { scrollbar-width: none; }",
      "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }",
    ].join("\n"),
  });
}

async function dumpDom(page) {
  return page.evaluate(
    ({ selector, props, max }) => {
      const root = document.querySelector(selector);
      if (root === null) {
        return null;
      }
      const rootRect = root.getBoundingClientRect();
      const nodes = [];
      const walk = (element, depth, path) => {
        if (nodes.length >= max) {
          return;
        }
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const computed = {};
        for (const prop of props) {
          computed[prop] = style[prop];
        }
        const before = getComputedStyle(element, "::before");
        const after = getComputedStyle(element, "::after");
        const text = Array.from(element.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? "")
          .join("")
          .trim();
        nodes.push({
          path,
          depth,
          tag: element.tagName.toLowerCase(),
          classes: Array.from(element.classList),
          attrs: Object.fromEntries(
            Array.from(element.attributes)
              .filter((attr) =>
                [
                  "role",
                  "type",
                  "aria-label",
                  "aria-checked",
                  "aria-pressed",
                  "aria-expanded",
                  "aria-disabled",
                  "disabled",
                  "data-qa",
                  "href",
                  "alt",
                  "placeholder",
                  "value",
                ].includes(attr.name),
              )
              .map((attr) => [attr.name, attr.value]),
          ),
          text: text.length > 120 ? `${text.slice(0, 117)}...` : text,
          rect: {
            x: Math.round((rect.x - rootRect.x) * 100) / 100,
            y: Math.round((rect.y - rootRect.y) * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
            height: Math.round(rect.height * 100) / 100,
          },
          computed,
          before:
            before.content === "none" || before.content === ""
              ? undefined
              : {
                  content: before.content,
                  width: before.width,
                  height: before.height,
                  backgroundColor: before.backgroundColor,
                  backgroundImage: before.backgroundImage,
                  borderTopLeftRadius: before.borderTopLeftRadius,
                  margin: `${before.marginTop} ${before.marginRight} ${before.marginBottom} ${before.marginLeft}`,
                  fontFamily: before.fontFamily,
                  fontSize: before.fontSize,
                  color: before.color,
                },
          after:
            after.content === "none" || after.content === ""
              ? undefined
              : {
                  content: after.content,
                  width: after.width,
                  height: after.height,
                  backgroundColor: after.backgroundColor,
                  color: after.color,
                },
        });
        let index = 0;
        for (const child of element.children) {
          walk(child, depth + 1, `${path}/${child.tagName.toLowerCase()}[${String(index)}]`);
          index += 1;
        }
      };
      walk(root, 0, root.tagName.toLowerCase());
      const variables = {};
      const rootStyle = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(rules)) {
          if (!("style" in rule)) {
            continue;
          }
          for (const name of Array.from(rule.style)) {
            if (name.startsWith("--dt_") && variables[name] === undefined) {
              const value = rootStyle.getPropertyValue(name) || bodyStyle.getPropertyValue(name);
              if (value !== "") {
                variables[name] = value.trim();
              }
            }
          }
        }
      }
      return {
        rendererRect: { width: rootRect.width, height: rootRect.height },
        devicePixelRatio: window.devicePixelRatio,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        variables,
        nodes,
      };
    },
    { selector: RENDERER_SELECTOR, props: RECORDED_STYLES, max: MAX_DOM_NODES },
  );
}

async function captureFixture(page, origin, team, fixture) {
  const rendererWidth = fixture.width ?? DEFAULT_RENDERER_WIDTH;
  const viewport = VIEWPORT_BY_RENDERER_WIDTH[rendererWidth];
  if (viewport === undefined) {
    throw new Error(`No Builder viewport calibrated for renderer width ${String(rendererWidth)}`);
  }
  await page.setViewportSize(viewport);
  const url = builderUrl(origin, team, builderPayload(fixture));
  // Hash-only navigations do not remount the Builder editor; bounce through
  // about:blank so every fixture starts from a cold preview.
  await page.goto("about:blank");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const renderer = page.locator(RENDERER_SELECTOR).first();
  await renderer.waitFor({ state: "visible", timeout: 60_000 });
  await ensureTheme(page, fixture.theme);
  await installCaptureCss(page);
  if (rendererWidth === 900) {
    // Slack's column caps below 900px; force the preview column like the
    // golden run did so the chart reflows at that width.
    await page.addStyleTag({
      content:
        ".p-bkb_preview__content, .p-block_kit_renderer { width: 900px !important; max-width: 900px !important; }",
    });
  }
  await page.evaluate(() => document.fonts.ready);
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
  const pngPath = `${outDir}/${fixture.id}.png`;
  await renderer.screenshot({ path: pngPath, animations: "disabled", caret: "hide", scale: "css" });
  const dom = await dumpDom(page);
  await writeFile(
    `${outDir}/${fixture.id}.dom.json`,
    JSON.stringify(
      {
        fixture: fixture.id,
        surface: fixture.surface,
        theme: fixture.theme,
        rendererWidth,
        observedWidth,
        builderUrl: url,
        payload: builderPayload(fixture),
        capturedAt: new Date().toISOString(),
        userAgent: await page.evaluate(() => navigator.userAgent),
        ...dom,
      },
      null,
      2,
    ),
  );
  return {
    id: fixture.id,
    width: observedWidth,
    height: box === null ? undefined : Math.round(box.height),
  };
}

async function main() {
  const fixtures = selectFixtures();
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.connectOverCDP(cdpUrl);
  try {
    const page = await findBuilderPage(browser);
    const current = new URL(page.url());
    if (!current.pathname.startsWith(BUILDER_PATH)) {
      throw new Error(
        `The Slack tab is at ${current.pathname}; sign in and open ${BUILDER_PATH} first`,
      );
    }
    const teamFromPath = current.pathname.slice(BUILDER_PATH.length).split("/")[0];
    const team = process.env["BKB_TEAM"] ?? (teamFromPath === "" ? undefined : teamFromPath);
    for (const fixture of fixtures) {
      const result = await captureFixture(page, current.origin, team, fixture);
      process.stdout.write(
        `${result.id}: ${String(result.width)}x${String(result.height)} -> ${outDir}/${result.id}.png\n`,
      );
    }
  } finally {
    // connectOverCDP: close() only disconnects; the operator's Chrome stays up.
    await browser.close();
  }
}

await main();
