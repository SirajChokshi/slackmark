#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = path.join(ROOT, "apps/site/src/docs");
const MARKDOWN_LINK_RE = /\]\((\/[^)\s#?]*|)(?:\?[^)\s#]*)?(?:#([^)\s]+))?\)/g;
const HREF_RE = /\bhref=["'](\/[^"'#?]*|)(?:\?[^"'#]*)?(?:#([^"']+))?["']/g;
const FENCE_RE = /^\s*(?:```|~~~)/u;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/u;

const files = await walk(DOCS_ROOT);
const routes = new Set(["/", "/react-blockkit", "/slackmark"]);
/** Route -> heading ids `rehype-slug` will emit for that page. */
const anchors = new Map();
for (const file of files) {
  const relative = path.relative(DOCS_ROOT, file).replaceAll("\\", "/");
  const [packageName, ...slugParts] = relative.replace(/\.mdx$/u, "").split("/");
  if (packageName === undefined) {
    continue;
  }
  const route = `/${packageName}/docs/${slugParts.join("/")}`;
  routes.add(`/${packageName}/docs`);
  routes.add(route);
  anchors.set(route, headingIds(await readFile(file, "utf8")));
}

const broken = [];
let checkedAnchors = 0;
for (const file of files) {
  const source = await readFile(file, "utf8");
  const selfRoute = routeOf(file);
  for (const pattern of [MARKDOWN_LINK_RE, HREF_RE]) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const target = match[1] ?? "";
      const fragment = match[2];
      const route = target === "" ? selfRoute : normalizeRoute(target);
      if (!routes.has(route)) {
        broken.push(`${path.relative(ROOT, file)} -> ${route}`);
        continue;
      }
      if (fragment === undefined) {
        continue;
      }
      checkedAnchors += 1;
      if (!anchors.get(route)?.has(fragment)) {
        broken.push(`${path.relative(ROOT, file)} -> ${route}#${fragment} (no such heading)`);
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

console.log(
  `check-doc-links: ok (${String(files.length)} pages, ${String(routes.size)} routes, ${String(checkedAnchors)} anchors)`,
);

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

function routeOf(file) {
  const relative = path.relative(DOCS_ROOT, file).replaceAll("\\", "/");
  return `/${relative.replace(/\.mdx$/u, "").replace("/", "/docs/")}`;
}

function normalizeRoute(route) {
  return route.length > 1 ? route.replace(/\/+$/u, "") : route;
}

/**
 * The ids `rehype-slug` adds to this page's headings. Slugging matches because
 * both sides use `github-slugger`; the inline stripping below covers the
 * markdown these docs actually put in headings (code spans and emphasis).
 */
function headingIds(source) {
  const slugger = new GithubSlugger();
  const ids = new Set();
  let inFence = false;
  for (const line of source.split("\n")) {
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    const heading = HEADING_RE.exec(line);
    if (heading?.[2] !== undefined) {
      ids.add(slugger.slug(stripInline(heading[2])));
    }
  }
  return ids;
}

/**
 * Heading text as `rehype-slug` sees it, which is the rendered text rather than
 * the markdown. Only code spans and links appear in these headings; emphasis
 * markers are deliberately left alone so `CAPABILITY_PRESETS` keeps its
 * underscore.
 */
function stripInline(text) {
  return text.replaceAll(/`([^`]*)`/gu, "$1").replaceAll(/\[([^\]]*)\]\([^)]*\)/gu, "$1");
}
