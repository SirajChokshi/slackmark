#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = path.join(ROOT, "apps/site/src/docs");
const MARKDOWN_LINK_RE = /\]\((\/[^)\s#?]+)(?:[?#][^)\s]*)?\)/g;
const HREF_RE = /\bhref=["'](\/[^"'#?]+)(?:[?#][^"']*)?["']/g;

const files = await walk(DOCS_ROOT);
const routes = new Set(["/", "/react-blockkit", "/slackmark"]);
for (const file of files) {
  const relative = path.relative(DOCS_ROOT, file).replaceAll("\\", "/");
  const [packageName, ...slugParts] = relative.replace(/\.mdx$/u, "").split("/");
  if (packageName === undefined) {
    continue;
  }
  routes.add(`/${packageName}/docs`);
  routes.add(`/${packageName}/docs/${slugParts.join("/")}`);
}

const broken = [];
for (const file of files) {
  const source = await readFile(file, "utf8");
  for (const pattern of [MARKDOWN_LINK_RE, HREF_RE]) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const route = normalizeRoute(match[1] ?? "");
      if (!routes.has(route)) {
        broken.push(`${path.relative(ROOT, file)} -> ${route}`);
      }
    }
  }
}

if (broken.length > 0) {
  console.error("Broken internal documentation links:");
  for (const entry of broken) {
    console.error(`  ${entry}`);
  }
  process.exit(1);
}

console.log(`check-doc-links: ok (${String(files.length)} pages, ${String(routes.size)} routes)`);

async function walk(directory) {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      output.push(...(await walk(target)));
    } else if (entry.name.endsWith(".mdx")) {
      output.push(target);
    }
  }
  return output;
}

function normalizeRoute(route) {
  return route.length > 1 ? route.replace(/\/+$/u, "") : route;
}
