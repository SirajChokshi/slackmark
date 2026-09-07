import { createHash } from "node:crypto";
import { copyFile, readFile, writeFile } from "node:fs/promises";

const captureDir = process.env["BKB_OUT"] ?? "captures/builder";
const goldensDir = "test/visual/goldens";
const manifestPath = `${goldensDir}/manifest.json`;
const ids = process.argv.slice(2);
if (ids.length === 0) {
  process.stderr.write("usage: promote-golden.mjs <fixture-id ...>\n");
  process.exit(2);
}

function browserLabel(userAgent) {
  const match = /Chrome\/(\d+)/.exec(userAgent);
  return match === null
    ? userAgent
    : `Google Chrome ${match[1]} (signed-in window over CDP, deviceScaleFactor 1)`;
}

async function main() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const id of ids) {
    const png = `${captureDir}/${id}.png`;
    const meta = JSON.parse(await readFile(`${captureDir}/${id}.dom.json`, "utf8"));
    if (meta.observedWidth !== meta.rendererWidth) {
      throw new Error(
        `${id}: Builder rendered ${String(meta.observedWidth)}px, fixture wants ${String(meta.rendererWidth)}px`,
      );
    }
    const declaredPopover =
      /--open-[a-z0-9-]+$/.test(id) &&
      Array.isArray(meta.states) &&
      meta.states.length > 0 &&
      meta.states.every((state) =>
        ["open", "hover", "focus", "active", "type"].includes(state.kind),
      );
    if (Array.isArray(meta.states) && meta.states.length > 0 && !declaredPopover) {
      throw new Error(`${id}: state captures are evidence, not goldens`);
    }
    const bytes = await readFile(png);
    await copyFile(png, `${goldensDir}/${id}.png`);
    manifest.goldens[`${id}.png`] = {
      fixture: id,
      rendererWidth: meta.rendererWidth,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      capturedAt: meta.capturedAt.slice(0, 10),
      browser: browserLabel(meta.userAgent),
      surface: meta.payload.type ?? "message",
    };
    process.stdout.write(`${id}: promoted (${String(bytes.length)} bytes)\n`);
  }
  const sorted = Object.fromEntries(
    Object.entries(manifest.goldens).toSorted(([a], [b]) => a.localeCompare(b)),
  );
  manifest.goldens = sorted;
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

await main();
