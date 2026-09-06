// Diffs a Builder capture against a renderer capture and writes a
// side-by-side review sheet (expected | actual | diff) plus a JSON summary.
//
// The comparison reproduces the suite's pixel rule (pixelmatch YIQ distance,
// threshold 0.2) so the reported ratio predicts what `toHaveScreenshot` will
// say once the Builder PNG becomes the golden. It does not run pixelmatch's
// anti-aliasing exclusion, so it over-counts glyph edges slightly — treat the
// ratio as an upper bound. Decoding and compositing run inside headless
// Chrome (canvas), so no image dependency is needed.
//
// Usage (from apps/visual-tests):
//   node scripts/compare-captures.mjs <expected.png> <actual.png> <out-prefix> [threshold]
//     [--crop x,y,w,h] [--scale n]
// Writes <out-prefix>-diff.png, <out-prefix>-sheet.png, <out-prefix>.json.
// --crop limits the comparison to a region and --scale magnifies the sheet
// (nearest neighbour) so sub-pixel offsets can be read off the review image.

import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

// pixelmatch's YIQ ceiling: 35215 is the maximum YIQ distance squared.
const YIQ_MAX_DELTA = 35215;
const DEFAULT_THRESHOLD = 0.2;
const SHEET_GUTTER = 16;

const argv = process.argv.slice(2);
let crop;
let scale = 1;
const positional = [];
for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index];
  if (arg === "--crop") {
    const [x, y, w, h] = (argv[index + 1] ?? "").split(",").map(Number);
    crop = { x, y, w, h };
    index += 1;
  } else if (arg === "--scale") {
    scale = Number(argv[index + 1]);
    index += 1;
  } else {
    positional.push(arg);
  }
}
const [expectedPath, actualPath, outPrefix, thresholdArg] = positional;
if (expectedPath === undefined || actualPath === undefined || outPrefix === undefined) {
  process.stderr.write(
    "usage: compare-captures.mjs <expected.png> <actual.png> <out-prefix> [threshold] [--crop x,y,w,h] [--scale n]\n",
  );
  process.exit(2);
}
const threshold = thresholdArg === undefined ? DEFAULT_THRESHOLD : Number(thresholdArg);

async function main() {
  const [expected, actual] = await Promise.all([readFile(expectedPath), readFile(actualPath)]);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(
      async ({ expectedB64, actualB64, maxDelta, gutter, crop, scale }) => {
        const load = (b64) =>
          new Promise((resolve, reject) => {
            const image = new Image();
            image.addEventListener("load", () => resolve(image), { once: true });
            image.addEventListener("error", () => reject(new Error("image decode failed")), {
              once: true,
            });
            image.src = `data:image/png;base64,${b64}`;
          });
        const [fullA, fullB] = await Promise.all([load(expectedB64), load(actualB64)]);
        // Optional crop: draw the region into a same-size canvas so the rest
        // of the pipeline sees two plain images.
        const cropped = (image) => {
          if (crop === undefined) {
            return image;
          }
          const canvas = document.createElement("canvas");
          canvas.width = crop.w;
          canvas.height = crop.h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ff00ff";
          ctx.fillRect(0, 0, crop.w, crop.h);
          ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
          canvas.naturalWidth = crop.w;
          canvas.naturalHeight = crop.h;
          return canvas;
        };
        const a = cropped(fullA);
        const b = cropped(fullB);
        const width = Math.max(a.naturalWidth, b.naturalWidth);
        const height = Math.max(a.naturalHeight, b.naturalHeight);
        const pixels = (image) => {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ff00ff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, width, height);
        };
        const pa = pixels(a);
        const pb = pixels(b);
        const diff = new ImageData(width, height);
        // pixelmatch color distance: alpha-blended RGB → YIQ, squared weights.
        const blend = (c, alpha) => 255 + (c - 255) * alpha;
        const rgb2y = (r, g, bl) => r * 0.29889531 + g * 0.58662247 + bl * 0.11448223;
        const rgb2i = (r, g, bl) => r * 0.59597799 - g * 0.2741761 - bl * 0.32180189;
        const rgb2q = (r, g, bl) => r * 0.21147017 - g * 0.52261711 + bl * 0.31114694;
        let different = 0;
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        for (let i = 0; i < width * height; i += 1) {
          const o = i * 4;
          const alphaA = pa.data[o + 3] / 255;
          const alphaB = pb.data[o + 3] / 255;
          const r1 = blend(pa.data[o], alphaA);
          const g1 = blend(pa.data[o + 1], alphaA);
          const b1 = blend(pa.data[o + 2], alphaA);
          const r2 = blend(pb.data[o], alphaB);
          const g2 = blend(pb.data[o + 1], alphaB);
          const b2 = blend(pb.data[o + 2], alphaB);
          const y = rgb2y(r1, g1, b1) - rgb2y(r2, g2, b2);
          const iq = rgb2i(r1, g1, b1) - rgb2i(r2, g2, b2);
          const q = rgb2q(r1, g1, b1) - rgb2q(r2, g2, b2);
          const delta = 0.5053 * y * y + 0.299 * iq * iq + 0.1957 * q * q;
          const x = i % width;
          const yPos = Math.floor(i / width);
          if (delta > maxDelta) {
            different += 1;
            diff.data[o] = 255;
            diff.data[o + 1] = 0;
            diff.data[o + 2] = 0;
            diff.data[o + 3] = 255;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (yPos < minY) minY = yPos;
            if (yPos > maxY) maxY = yPos;
          } else {
            // Faded grayscale of the expected image keeps the diff legible.
            const gray = 255 - (255 - rgb2y(r1, g1, b1)) * 0.1;
            diff.data[o] = gray;
            diff.data[o + 1] = gray;
            diff.data[o + 2] = gray;
            diff.data[o + 3] = 255;
          }
        }
        const diffCanvas = document.createElement("canvas");
        diffCanvas.width = width;
        diffCanvas.height = height;
        diffCanvas.getContext("2d").putImageData(diff, 0, 0);
        const sheet = document.createElement("canvas");
        const sw = width * scale;
        const sh = height * scale;
        sheet.width = sw * 3 + gutter * 4;
        sheet.height = sh + gutter * 2;
        const sctx = sheet.getContext("2d");
        sctx.imageSmoothingEnabled = false;
        sctx.fillStyle = "#888b91";
        sctx.fillRect(0, 0, sheet.width, sheet.height);
        sctx.drawImage(a, gutter, gutter, sw, sh);
        sctx.drawImage(b, sw + gutter * 2, gutter, sw, sh);
        sctx.drawImage(diffCanvas, sw * 2 + gutter * 3, gutter, sw, sh);
        return {
          width,
          height,
          expectedSize: { width: a.naturalWidth, height: a.naturalHeight },
          actualSize: { width: b.naturalWidth, height: b.naturalHeight },
          differentPixels: different,
          ratio: different / (width * height),
          diffBounds:
            maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
          diffPng: diffCanvas.toDataURL("image/png").split(",")[1],
          sheetPng: sheet.toDataURL("image/png").split(",")[1],
        };
      },
      {
        expectedB64: expected.toString("base64"),
        actualB64: actual.toString("base64"),
        maxDelta: YIQ_MAX_DELTA * threshold * threshold,
        gutter: SHEET_GUTTER,
        crop,
        scale,
      },
    );
    const { diffPng, sheetPng, ...summary } = result;
    await writeFile(`${outPrefix}-diff.png`, Buffer.from(diffPng, "base64"));
    await writeFile(`${outPrefix}-sheet.png`, Buffer.from(sheetPng, "base64"));
    const report = { expected: expectedPath, actual: actualPath, threshold, ...summary };
    await writeFile(`${outPrefix}.json`, JSON.stringify(report, null, 2));
    const sizeNote =
      summary.expectedSize.width === summary.actualSize.width &&
      summary.expectedSize.height === summary.actualSize.height
        ? ""
        : ` (size mismatch: expected ${String(summary.expectedSize.width)}x${String(
            summary.expectedSize.height,
          )}, actual ${String(summary.actualSize.width)}x${String(summary.actualSize.height)})`;
    process.stdout.write(
      `${String(summary.differentPixels)} pixels differ (ratio ${summary.ratio.toFixed(4)})${sizeNote}\n`,
    );
  } finally {
    await browser.close();
  }
}

await main();
