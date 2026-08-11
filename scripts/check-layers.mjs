#!/usr/bin/env node
/**
 * Deterministic import-layer check for the slackmark package in packages/core/src.
 * Order: foundation → blocks → capabilities → budget → adapters|mermaid|parsers
 * → registry → assemble|validate → converter → index
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, "../packages/core/src");

const LAYER = {
  foundation: 0,
  blocks: 1,
  capabilities: 2,
  budget: 3,
  adapters: 4,
  mermaid: 4,
  parsers: 4,
  renderers: 4,
  slack: 4,
  registry: 5,
  assemble: 6,
  validate: 6,
  converter: 7,
  index: 8,
};

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'";]+?\s+from\s+)?["'](\.[^"']+)["']/g;

function layerOf(file) {
  const rel = path.relative(SRC, file).replaceAll("\\", "/");
  if (rel === "index.ts" || rel === "renderers.ts" || rel === "slack.ts") {
    return LAYER.index;
  }
  const top = rel.split("/")[0];
  // Shared non-layered modules:
  // - constants/errors/assert-never/json-stable-number: foundation (no upward imports)
  // - types.ts: API types that import blocks + capabilities → budget layer
  if (
    rel === "constants.ts" ||
    rel === "errors.ts" ||
    rel === "receipts.ts" ||
    rel === "assert-never.ts" ||
    rel === "utf16.ts" ||
    rel === "json-stable-number.ts" ||
    rel === "web-globals.d.ts"
  ) {
    return LAYER.foundation;
  }
  if (rel === "types.ts") {
    return LAYER.budget;
  }
  if (top in LAYER) return LAYER[top];
  throw new Error(`Unknown layer for ${rel}`);
}

async function walk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(p)));
    else if (ent.name.endsWith(".ts")) out.push(p);
  }
  return out;
}

function resolveImport(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, path.join(base, "index.ts")];
  return candidates;
}

const files = await walk(SRC);
const errors = [];

for (const file of files) {
  const fromLayer = layerOf(file);
  const text = await readFile(file, "utf8");
  IMPORT_RE.lastIndex = 0;
  let m;
  while ((m = IMPORT_RE.exec(text)) !== null) {
    const spec = m[1];
    if (!spec.startsWith(".")) continue;
    const candidates = resolveImport(file, spec.replace(/\.js$/, ""));
    let target = null;
    for (const c of candidates) {
      if (files.includes(c) || files.includes(`${c}.ts`)) {
        target = files.includes(c) ? c : `${c}.ts`;
        break;
      }
      // try with .ts appended after stripping
      const ts = c.endsWith(".ts") ? c : `${c}.ts`;
      if (files.includes(ts)) {
        target = ts;
        break;
      }
    }
    if (target === null) {
      // external-ish relative that didn't resolve — try direct
      const direct = path.resolve(path.dirname(file), spec.replace(/\.js$/, ".ts"));
      if (!files.includes(direct)) continue;
      target = direct;
    }
    const toLayer = layerOf(target);
    if (toLayer > fromLayer) {
      errors.push(
        `${path.relative(SRC, file)} (L${fromLayer}) → ${path.relative(SRC, target)} (L${toLayer})`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error("Layer boundary violations:");
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}

console.log(`check-layers: ok (${files.length} files)`);
