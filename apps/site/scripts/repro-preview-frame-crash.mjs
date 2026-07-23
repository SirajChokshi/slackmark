/**
 * Repro / regression check for PreviewFrame null-documentElement crash.
 *
 * Symptom (Waku ErrorBoundary):
 *   "Caught an unexpected error — Error: Cannot read properties of null (reading 'dataset')"
 *
 * Cause: mountPreviewStyles reads documentElement.dataset without guarding
 * documentElement === null. contentDocument can be non-null while
 * documentElement is null (document.open / srcDoc re-init). Same-route
 * remounts and load-listener races hit that window.
 *
 * Usage (dev server on BASE_URL):
 *   node apps/site/scripts/repro-preview-frame-crash.mjs
 *
 * Env:
 *   EXPECT_ERROR=1  — require the live PreviewFrame crash (pre-fix)
 *   ITERATIONS      — rapid-nav iterations (default 25)
 */
import { chromium } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3010";
const ITERATIONS = Number(process.env.ITERATIONS ?? "25");
const EXPECT_ERROR = process.env.EXPECT_ERROR === "1";
const DATASET_NULL_RE = /Cannot read properties of null \(reading ['"]dataset['"]\)/i;

const routes = ["/react-blockkit", "/slackmark"];

/**
 * Iframe documents use a realm-specific Document.prototype. Walk from the
 * contentDocument to find the owner of the documentElement getter.
 */
async function withForcedNullDocumentElement(page, fn) {
  return page.evaluate(async (serializedFn) => {
    const frame = document.querySelector('iframe[title="Isolated Slack message preview"]');
    if (!(frame instanceof HTMLIFrameElement) || frame.contentDocument === null) {
      return { ok: false, reason: "iframe/document missing" };
    }
    const doc = frame.contentDocument;
    let owner = Object.getPrototypeOf(doc);
    while (owner && Object.getOwnPropertyDescriptor(owner, "documentElement") === undefined) {
      owner = Object.getPrototypeOf(owner);
    }
    const descriptor = owner
      ? Object.getOwnPropertyDescriptor(owner, "documentElement")
      : undefined;
    if (owner === null || descriptor?.get === undefined) {
      return { ok: false, reason: "documentElement getter missing" };
    }

    let forceNull = true;
    Object.defineProperty(owner, "documentElement", {
      configurable: true,
      enumerable: descriptor.enumerable,
      get() {
        if (forceNull) {
          return null;
        }
        return descriptor.get.call(this);
      },
    });

    try {
      // Re-dispatch load so PreviewFrame's synchronizeDocument runs now.
      // A couple retries cover StrictMode / remount listener timing.
      for (let i = 0; i < 3; i += 1) {
        frame.dispatchEvent(new Event("load"));
        await new Promise((r) => setTimeout(r, 30));
      }
      const bodyText = document.body?.innerText ?? "";
      return {
        ok: true,
        errorBoundaryUI: /Caught an unexpected error/i.test(bodyText),
        datasetInUI: /reading ['"]dataset['"]/i.test(bodyText),
        bodySlice: bodyText.slice(0, 240),
      };
    } finally {
      forceNull = false;
      Object.defineProperty(owner, "documentElement", descriptor);
      void serializedFn;
    }
  }, null);
}

async function proveDocumentOpenRace(page) {
  return page.evaluate(() => {
    const iframe = document.createElement("iframe");
    document.body.append(iframe);
    iframe.srcdoc = "<!doctype html><html><head></head><body></body></html>";
    return new Promise((resolve) => {
      iframe.addEventListener(
        "load",
        () => {
          const doc = iframe.contentDocument;
          const errors = [];
          doc.open();
          const documentElementIsNull = doc.documentElement === null;
          try {
            void doc.documentElement.dataset["previewStyles"];
          } catch (error) {
            errors.push(String(error));
          }
          doc.write("<!doctype html><html><head></head><body></body></html>");
          doc.close();
          iframe.remove();
          resolve({ documentElementIsNull, errors });
        },
        { once: true },
      );
    });
  });
}

async function rapidSameRouteNav(page, path) {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('iframe[title="Isolated Slack message preview"]', {
    timeout: 30_000,
  });
  const link = page.locator(`nav a[href="${path}"]`);
  for (let i = 0; i < ITERATIONS; i += 1) {
    await Promise.all([
      link.click({ force: true, noWaitAfter: true }).catch(() => undefined),
      link.click({ force: true, noWaitAfter: true }).catch(() => undefined),
    ]);
    await page.waitForTimeout(15);
  }
  await page.waitForTimeout(250);
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (error) => {
    consoleErrors.push(String(error?.stack ?? error));
  });

  console.log("=== 1) document.open race (DOM-level) ===");
  await page.goto("about:blank");
  const openRace = await proveDocumentOpenRace(page);
  console.log(JSON.stringify(openRace, null, 2));

  const liveResults = [];
  for (const path of routes) {
    console.log(`\n=== 2) live PreviewFrame under null documentElement (${path}) ===`);
    consoleErrors.length = 0;
    await page.goto(`${BASE_URL}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('iframe[title="Isolated Slack message preview"]', {
      timeout: 30_000,
    });
    await page.waitForTimeout(150);
    const result = await withForcedNullDocumentElement(page);
    const datasetConsole = consoleErrors.filter((e) => DATASET_NULL_RE.test(e));
    console.log("trigger", {
      ok: result.ok,
      errorBoundaryUI: result.errorBoundaryUI,
      datasetInUI: result.datasetInUI,
      datasetConsoleErrors: datasetConsole.length,
    });
    if (result.bodySlice && result.errorBoundaryUI) {
      console.log("UI:", result.bodySlice.replaceAll("\n", " | "));
    }
    if (datasetConsole[0]) {
      console.log("console:", datasetConsole[0].split("\n").slice(0, 4).join(" | "));
    }
    liveResults.push({ path, result, datasetConsole });
  }

  let navDatasetErrors = 0;
  for (const path of routes) {
    console.log(`\n=== 3) rapid same-route clicks (${path}, ${ITERATIONS}x) ===`);
    consoleErrors.length = 0;
    await rapidSameRouteNav(page, path);
    const datasetErrors = consoleErrors.filter((e) => DATASET_NULL_RE.test(e));
    navDatasetErrors += datasetErrors.length;
    console.log(`datasetErrors=${datasetErrors.length}`);
  }

  await browser.close();

  const openRaceHit =
    openRace.documentElementIsNull === true && openRace.errors.some((e) => DATASET_NULL_RE.test(e));
  const liveHit = liveResults.some(
    (r) =>
      (r.result.errorBoundaryUI && r.result.datasetInUI) || r.datasetConsole.length > 0,
  );
  const liveClean = liveResults.every(
    (r) => !r.result.errorBoundaryUI && r.datasetConsole.length === 0,
  );

  console.log("\n=== SUMMARY ===");
  console.log(`BASE_URL=${BASE_URL}`);
  console.log(`openRaceConfirmed=${openRaceHit}`);
  console.log(`livePreviewFrameCrash=${liveHit}`);
  console.log(`rapidNavDatasetErrors=${navDatasetErrors}`);

  if (EXPECT_ERROR) {
    if (!openRaceHit || !liveHit) {
      console.error("EXPECTED crash was not observed");
      process.exit(2);
    }
    console.log("Repro confirmed: live PreviewFrame null-dataset crash");
    process.exit(0);
  }

  if (!openRaceHit) {
    console.error("DOM open-race probe failed unexpectedly");
    process.exit(2);
  }
  if (!liveClean || navDatasetErrors > 0) {
    console.error("FAIL: PreviewFrame still crashes under null documentElement / rapid nav");
    process.exit(1);
  }
  console.log("PASS: PreviewFrame guards null documentElement; rapid nav clean");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
