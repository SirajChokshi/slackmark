import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const MARKDOWN_ROUTE_SOURCE = "^/.*\\.md$";
const LLMS_TEXT_ROUTE_SOURCE = "^/(?:llms|llms-full)\\.txt$";

const MARKDOWN_HEADER_ROUTE = {
  src: MARKDOWN_ROUTE_SOURCE,
  headers: {
    "content-type": "text/markdown; charset=utf-8",
  },
  continue: true,
};

const LLMS_TEXT_HEADER_ROUTE = {
  src: LLMS_TEXT_ROUTE_SOURCE,
  headers: {
    "content-type": "text/plain; charset=utf-8",
  },
  continue: true,
};

const MANAGED_ROUTE_SOURCES = new Set([MARKDOWN_ROUTE_SOURCE, LLMS_TEXT_ROUTE_SOURCE]);

function isMissingFileError(error) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function isRoute(value) {
  return typeof value === "object" && value !== null && "src" in value;
}

/**
 * Waku's Vercel adapter snapshots dist/public into .vercel/output/static during
 * `waku build`. LLM files are generated afterward, so refresh that snapshot
 * and add deterministic media types before Vercel deploys the Build Output API
 * artifact.
 */
export async function finalizeVercelOutput({ siteRoot, required = false }) {
  const outputRoot = path.join(siteRoot, ".vercel/output");
  const configPath = path.join(outputRoot, "config.json");
  let configSource;
  try {
    configSource = await readFile(configPath, "utf8");
  } catch (error) {
    if (!required && isMissingFileError(error)) {
      return false;
    }
    throw error;
  }

  const config = JSON.parse(configSource);
  if (!Array.isArray(config.routes)) {
    throw new Error(`${configPath}: expected a routes array`);
  }

  await cp(path.join(siteRoot, "dist/public"), path.join(outputRoot, "static"), {
    force: true,
    recursive: true,
  });

  const unmanagedRoutes = config.routes.filter(
    (route) => !isRoute(route) || !MANAGED_ROUTE_SOURCES.has(route.src),
  );
  config.routes = [MARKDOWN_HEADER_ROUTE, LLMS_TEXT_HEADER_ROUTE, ...unmanagedRoutes];
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  return true;
}
