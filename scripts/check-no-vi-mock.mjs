#!/usr/bin/env node
/**
 * Fails if slackmark or react-blockkit tests use banned vitest module-mocking APIs.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BANNED = /\bvi\.(mock|doMock|unmock|doUnmock|importMock|hoisted)\s*\(/g;

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    if (ent.name === "node_modules" || ent.name === "dist") continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(p, out);
    else if (/\.(test|spec)\.ts$/.test(ent.name) || /\/test\//.test(p)) {
      if (ent.name.endsWith(".ts")) out.push(p);
    }
  }
  return out;
}

const files = await walk(path.join(ROOT, "packages"));
const hits = [];
for (const file of files) {
  const text = await readFile(file, "utf8");
  BANNED.lastIndex = 0;
  if (BANNED.test(text)) {
    hits.push(path.relative(ROOT, file));
  }
}

if (hits.length > 0) {
  console.error("Banned vi.mock-family usage:");
  for (const h of hits) console.error(`  ${h}`);
  process.exit(1);
}

console.log(`check-no-vi-mock: ok (${files.length} test files)`);
