#!/usr/bin/env node
/**
 * Decide which CI jobs a change needs, from the pnpm workspace dependency graph.
 *
 * Selection is `pnpm --filter "...[<base>]"` — changed packages *and their dependents* —
 * rather than hand-maintained path globs, so a change in packages/core correctly pulls in
 * react-blockkit, slackmark-node, and every app that consumes them.
 *
 * Two escape hatches keep the graph honest:
 *   - Root-level shared config (lockfile, workspace manifest, root tsconfig, lint/knip
 *     config, the workflows themselves, scripts/) is invisible to the package graph, so it
 *     forces a full run.
 *   - Anything unresolvable (missing base ref, pnpm failure, empty diff, non-PR event) also
 *     forces a full run. Detection may over-run; it may never under-run.
 *
 * Usage: node scripts/ci-affected.mjs --base <sha-or-ref> [--event <github-event-name>]
 * Emits `key=value` lines to $GITHUB_OUTPUT when set, a table to $GITHUB_STEP_SUMMARY when
 * set, and the decision to stdout always.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import path from "node:path";

/** Paths the package graph cannot see. Any hit forces every job to run. */
const ROOT_CONFIG_PATTERNS = [
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^package\.json$/,
  /^tsconfig[^/]*\.json$/,
  /^\.github\/workflows\//,
  /^\.oxlintrc\.json$/,
  /^\.oxfmtrc\.json$/,
  /^\.npmrc$/,
  /^knip\.json$/,
  /^scripts\//,
];

/** Prose and site sources. A change confined to these skips the heavy runtime gates. */
const DOCS_PATTERNS = [/^apps\/site\//, /^docs\//, /\.mdx?$/];

/**
 * Runnable examples are never prose, whatever their extension. They are the only
 * code `example:smoke` executes and the docs excerpt them, so a change here has to
 * reach the heavy gate. Today they are all `.ts` and would fall through anyway;
 * this makes that an invariant rather than an accident of the pnpm graph.
 */
const NEVER_DOCS_PATTERNS = [/^packages\/[^/]+\/examples\//];

function parseArgs(argv) {
  const args = { base: "", event: "" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--base") args.base = argv[i + 1] ?? "";
    if (argv[i] === "--event") args.event = argv[i + 1] ?? "";
  }
  return args;
}

function run(command, args) {
  return execFileSync(command, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/**
 * pnpm prints engine warnings around the payload, so slice the JSON array out rather than
 * parsing the whole stream.
 */
function parseJsonArray(text) {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1) throw new Error(`no JSON array in pnpm output: ${text}`);
  return JSON.parse(text.slice(start, end + 1));
}

function decide({ base, event }) {
  if (event !== "" && event !== "pull_request") {
    return { full: true, reason: `event "${event}" is not a pull request` };
  }
  if (base === "") {
    return { full: true, reason: "no base ref supplied" };
  }

  let changed;
  try {
    changed = run("git", ["diff", "--name-only", "--no-renames", `${base}...HEAD`])
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
  } catch (error) {
    return { full: true, reason: `git diff against ${base} failed: ${error.message}` };
  }
  if (changed.length === 0) {
    return { full: true, reason: `no files changed against ${base}` };
  }

  const rootHits = changed.filter((file) =>
    ROOT_CONFIG_PATTERNS.some((pattern) => pattern.test(file)),
  );
  if (rootHits.length > 0) {
    return { full: true, changed, reason: `shared root config changed: ${rootHits.join(", ")}` };
  }

  let projects;
  try {
    projects = parseJsonArray(
      run("pnpm", ["ls", "--recursive", "--depth", "-1", "--json", "--filter", `...[${base}]`]),
    );
  } catch (error) {
    return { full: true, changed, reason: `pnpm workspace selection failed: ${error.message}` };
  }

  const repoRoot = path.resolve(run("git", ["rev-parse", "--show-toplevel"]).trim());
  const selected = projects.filter((project) => path.resolve(project.path) !== repoRoot);
  const affected = selected.map((project) => project.name).sort();
  const docsOnly = changed.every(
    (file) =>
      DOCS_PATTERNS.some((pattern) => pattern.test(file)) &&
      !NEVER_DOCS_PATTERNS.some((pattern) => pattern.test(file)),
  );

  // Prose lives next to code (`.changeset/*.md`, package READMEs) and pnpm attributes those
  // to the workspace root, so path classification wins here: markdown cannot change what gets
  // packed, published, or executed on a runtime.
  if (docsOnly) {
    return {
      full: false,
      heavy: false,
      docsOnly: true,
      changed,
      affected,
      reason: "docs/site only",
    };
  }
  if (selected.length !== projects.length) {
    return { full: true, changed, affected, reason: "pnpm selected the workspace root project" };
  }

  // The heavy job packs/publints/attws every publishable package and exercises them on the
  // renderer and runtime matrices; private apps are consumers and cannot invalidate any of it.
  const publishable = selected.filter((project) => project.private !== true).map((p) => p.name);
  if (publishable.length === 0) {
    return {
      full: false,
      heavy: false,
      changed,
      affected,
      reason:
        affected.length === 0
          ? "no workspace package affected"
          : `only private packages affected: ${affected.join(", ")}`,
    };
  }
  return {
    full: false,
    heavy: true,
    changed,
    affected,
    reason: `publishable packages affected: ${publishable.sort().join(", ")}`,
  };
}

/**
 * $GITHUB_OUTPUT uses one `key=value` line per output, so a multi-line value (a git or pnpm
 * error message reaches `reason`) would corrupt every output that follows it.
 */
function oneLine(value) {
  return value.replace(/\s+/g, " ").trim().slice(0, 400);
}

const { base, event } = parseArgs(process.argv.slice(2));
const decision = decide({ base, event });
const outputs = {
  full: String(decision.full === true),
  heavy: String(decision.full === true || decision.heavy === true),
  docs_only: String(decision.docsOnly === true),
  affected: (decision.affected ?? []).join(","),
  reason: oneLine(decision.reason),
};

console.log(`base=${base || "(none)"} event=${event || "(none)"}`);
console.log(`changed files: ${decision.changed?.length ?? "(not computed)"}`);
for (const [key, value] of Object.entries(outputs)) console.log(`${key}=${value}`);

if (process.env.GITHUB_OUTPUT) {
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
  appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = Object.entries(outputs).map(([key, value]) => `| \`${key}\` | ${value || "—"} |`);
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Affected-package detection\n\n| output | value |\n| --- | --- |\n${rows.join("\n")}\n\n`,
  );
}
