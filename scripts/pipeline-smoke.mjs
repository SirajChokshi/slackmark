#!/usr/bin/env node
/**
 * SlackMark → Block Kit smoke test (offline, public validation, optional scratch post).
 *
 * Requires a built `slackmark` package first:
 *   pnpm -r build
 */
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  runAuthenticatedCanaries,
  runPublicCanaries,
  wireBlocks,
} from "./slack-canary-runtime.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(__dirname, "fixtures");
const DEFAULT_CORE_ENTRY = path.join(ROOT, "packages/core/dist/index.js");

const FIXTURE_NAMES = ["kitchen-sink.md", "huge-split.md", "hostile.md"];

const HELP = `pipeline-smoke.mjs — offline, public, and optional authenticated Slack validation

Usage:
  node scripts/pipeline-smoke.mjs
      Convert fixtures and representative canaries; validate offline.
  node scripts/pipeline-smoke.mjs --validate-live
      Also call public blocks.validate with bounded backoff.
  node scripts/pipeline-smoke.mjs --post
      Publicly validate, post canaries to a scratch channel, then delete them.
  node scripts/pipeline-smoke.mjs --post-only
      Post/delete only; for the final secret-scoped workflow process.
  node scripts/pipeline-smoke.mjs --post --dry-run
      Exercise authenticated canary preparation without network or credentials.
  node scripts/pipeline-smoke.mjs --core-entry /path/to/dist/index.js
      Run the same checks against an installed packed artifact.
  node scripts/pipeline-smoke.mjs --artifact-label slackmark@0.6.5
      Label retained public/authenticated evidence with the tested artifact.

Environment (--post only, unless --dry-run):
  SLACK_CANARY_BOT_TOKEN   Scratch-app token with chat:write + channels:history
  SLACK_CANARY_CHANNEL_ID  Scratch channel containing that bot

Exit status:
  Non-zero on conversion, offline validation, public validation, post, or
  cleanup failure. Tokens and channel IDs are never logged.

Build first:
  pnpm -r build
`;

function parseArgs(argv) {
  const flags = {
    post: false,
    postOnly: false,
    dryRun: false,
    validateLive: false,
    help: false,
    coreEntry: DEFAULT_CORE_ENTRY,
    artifactLabel: "workspace",
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else if (arg === "--post") {
      flags.post = true;
    } else if (arg === "--post-only") {
      flags.post = true;
      flags.postOnly = true;
    } else if (arg === "--dry-run") {
      flags.dryRun = true;
    } else if (arg === "--validate-live") {
      flags.validateLive = true;
    } else if (arg === "--core-entry") {
      const entry = argv[index + 1];
      if (entry === undefined || entry.startsWith("-")) {
        throw new Error("--core-entry requires a file path");
      }
      flags.coreEntry = path.resolve(entry);
      index += 1;
    } else if (arg === "--artifact-label") {
      const label = argv[index + 1];
      if (label === undefined || label.startsWith("-")) {
        throw new Error("--artifact-label requires a value");
      }
      flags.artifactLabel = label;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${String(arg)}. Run with --help for usage.`);
    }
  }
  return flags;
}

async function assertCoreBuilt(coreEntry) {
  try {
    await access(coreEntry);
  } catch {
    throw new Error(`The slackmark entry is missing: ${coreEntry}`);
  }
}

async function loadCore(coreEntry) {
  // Windows absolute paths (C:\...) are not valid ESM specifiers — dynamic
  // import needs a file:// URL there; harmless everywhere else.
  return import(pathToFileURL(coreEntry).href);
}

async function loadFixtures() {
  const out = [];
  for (const name of FIXTURE_NAMES) {
    const filePath = path.join(FIXTURES_DIR, name);
    const markdown = await readFile(filePath, "utf8");
    out.push({ name, markdown });
  }
  const dirEntries = await readdir(FIXTURES_DIR);
  const extras = dirEntries.filter((f) => f.endsWith(".md") && !FIXTURE_NAMES.includes(f));
  if (extras.length > 0) {
    console.warn(`Ignoring extra fixtures: ${extras.join(", ")}`);
  }
  return out;
}

function convertOptionsFor(name) {
  const base = { overflow: "split" };
  if (name === "kitchen-sink.md") {
    return { ...base, enableFrontmatter: true };
  }
  return base;
}

function blockTypeHistogram(blocks) {
  /** @type {Record<string, number>} */
  const hist = {};
  for (const block of blocks) {
    const t = block.type;
    hist[t] = (hist[t] ?? 0) + 1;
  }
  return hist;
}

function mergeHistograms(a, b) {
  /** @type {Record<string, number>} */
  const merged = { ...a };
  for (const [k, v] of Object.entries(b)) {
    merged[k] = (merged[k] ?? 0) + v;
  }
  return merged;
}

function formatHistogram(hist) {
  const keys = Object.keys(hist).sort();
  if (keys.length === 0) return "(none)";
  return keys.map((k) => `${k}:${String(hist[k])}`).join(" ");
}

function summarizeDegradations(degradations) {
  /** @type {Record<string, number>} */
  const byReason = {};
  for (const d of degradations) {
    byReason[d.reason] = (byReason[d.reason] ?? 0) + 1;
  }
  const reasons = Object.keys(byReason).sort();
  return { count: degradations.length, byReason, reasons };
}

/**
 * @param {import('../packages/core/dist/index.js').Block[]} blocks
 * @returns {{ ok: true } | { ok: false, issues: { path: string, message: string }[] }}
 */
function validateBlocksSafe(blocks, validateBlocks) {
  try {
    validateBlocks(blocks);
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("validateBlocks failed:")) {
      const detail = err.message.slice("validateBlocks failed: ".length);
      const issues = detail.split("; ").map((part) => {
        const sep = part.indexOf(": ");
        if (sep === -1) return { path: "$", message: part };
        return { path: part.slice(0, sep), message: part.slice(sep + 2) };
      });
      return { ok: false, issues };
    }
    throw err;
  }
}

async function buildCanaryCases(core) {
  const { convert } = core;
  const nativeTableMarkdown = `| Name | Score | Guide |
| --- | ---: | --- |
| Ada | 10 | [Slack guide](https://example.com/slack-guide) |`;
  const dataValues = [
    "9".repeat(309),
    "1e309",
    "1e-9999",
    "1",
    "1.0",
    "-0",
    ...Array.from({ length: 49 }, () => "2"),
  ];
  const dataTableMarkdown = `| Value |
| ---: |
${dataValues.map((value) => `| ${value} |`).join("\n")}`;

  const nativeTable = await convert(nativeTableMarkdown);
  const dataTable = await convert(dataTableMarkdown);
  const chart = await convert(`\`\`\`mermaid
pie title Canary
"A" : 1
"B" : 2
\`\`\``);
  const markdown = await convert("# Canary\n\n**Markdown block**", {
    strategy: "markdown-block",
  });
  const fallback = await convert(nativeTableMarkdown, { capabilities: "conservative" });

  return [
    {
      name: "legacy-raw-number",
      blocks: [
        {
          type: "table",
          rows: [
            [
              { type: "raw_text", text: "Label" },
              { type: "raw_text", text: "Value" },
            ],
            [
              { type: "raw_text", text: "finite" },
              { type: "raw_number", value: 42, text: "42" },
            ],
          ],
          column_settings: [{}, { align: "right" }],
        },
      ],
      text: "Slackmark canary: finite raw number",
    },
    canaryFromResult("native-table-links-settings", nativeTable, "table"),
    canaryFromResult("data-table-numeric-boundaries", dataTable, "data_table"),
    canaryFromResult("native-chart", chart, "data_visualization"),
    canaryFromResult("markdown-block", markdown, "markdown"),
    canaryFromResult("conservative-fallback", fallback, "rich_text", ["table", "markdown"]),
  ];
}

function canaryFromResult(name, result, requiredType, forbiddenTypes = []) {
  const types = result.blocks.map((block) => block.type);
  if (!types.includes(requiredType) || forbiddenTypes.some((type) => types.includes(type))) {
    throw new Error(
      `${name} emitted unexpected block types: ${types.length > 0 ? types.join(", ") : "(none)"}`,
    );
  }
  return { name, blocks: result.blocks, text: result.text };
}

async function runFixtureOffline(fixture, core) {
  const { convert, convertToMessages, validateBlocks } = core;
  const options = convertOptionsFor(fixture.name);
  /** @type {string | null} */
  let convertError = null;
  /** @type {import('../packages/core/dist/index.js').ConversionResult | null} */
  let single = null;
  try {
    single = await convert(fixture.markdown, options);
  } catch (err) {
    convertError = err instanceof Error ? err.message : String(err);
  }

  /** @type {import('../packages/core/dist/index.js').ConversionMessagesResult | null} */
  let multi = null;
  /** @type {string | null} */
  let multiError = null;
  try {
    multi = await convertToMessages(fixture.markdown, options);
  } catch (err) {
    multiError = err instanceof Error ? err.message : String(err);
  }

  const messages = multi?.messages ?? [];
  const degradations = multi?.degradations ?? single?.degradations ?? [];

  /** @type {{ path: string, message: string }[]} */
  const allIssues = [];
  /** @type {Record<string, number>} */
  let hist = {};

  if (single && !convertError) {
    const v = validateBlocksSafe(single.blocks, validateBlocks);
    if (!v.ok) allIssues.push(...v.issues.map((i) => ({ ...i, path: `convert:${i.path}` })));
  }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg) continue;
    const v = validateBlocksSafe(msg.blocks, validateBlocks);
    if (!v.ok) {
      for (const issue of v.issues) {
        allIssues.push({ path: `msg[${String(i)}].${issue.path}`, message: issue.message });
      }
    }
    hist = mergeHistograms(hist, blockTypeHistogram(msg.blocks));
  }

  const deg = summarizeDegradations(degradations);
  const failed = convertError !== null || multiError !== null || allIssues.length > 0;

  return {
    name: fixture.name,
    messageCount: messages.length,
    histogram: hist,
    degradations: deg,
    validationIssues: allIssues,
    convertError,
    multiError,
    failed,
  };
}

function printFixtureReport(report) {
  console.log(`--- ${report.name} ---`);
  if (report.convertError) {
    console.log(`  convert(): REJECTED — ${report.convertError}`);
  }
  if (report.multiError) {
    console.log(`  convertToMessages(): REJECTED — ${report.multiError}`);
  }
  console.log(`  messages: ${String(report.messageCount)}`);
  console.log(`  block types (all messages): ${formatHistogram(report.histogram)}`);
  console.log(`  degradations: ${String(report.degradations.count)}`);
  if (report.degradations.reasons.length > 0) {
    for (const reason of report.degradations.reasons) {
      console.log(`    - ${reason} (${String(report.degradations.byReason[reason])})`);
    }
  }
  if (report.validationIssues.length === 0) {
    console.log("  validation: ok");
  } else {
    console.log(`  validation: ${String(report.validationIssues.length)} issue(s)`);
    for (const issue of report.validationIssues) {
      console.log(`    ${issue.path}: ${issue.message}`);
    }
  }
  console.log("");
}

function runCanariesOffline(cases, validateBlocks) {
  const failures = [];
  for (const canary of cases) {
    try {
      const blocks = wireBlocks(canary.blocks);
      validateBlocks(blocks);
      console.log(`  ${canary.name}: ok`);
    } catch (error) {
      failures.push(`${canary.name}: ${errorMessage(error)}`);
      console.log(`  ${canary.name}: FAILED`);
    }
  }
  return failures;
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(HELP);
    return;
  }

  await assertCoreBuilt(flags.coreEntry);
  const core = await loadCore(flags.coreEntry);
  const evidenceContext = {
    artifact: flags.artifactLabel,
    commit: process.env["GITHUB_SHA"] ?? "local",
  };

  let anyFailed = false;
  if (!flags.postOnly) {
    console.log("=== pipeline-smoke (offline validation) ===");
    console.log("");
    for (const fixture of await loadFixtures()) {
      const report = await runFixtureOffline(fixture, core);
      printFixtureReport(report);
      if (report.failed) {
        anyFailed = true;
      }
    }
  }

  const canaries = await buildCanaryCases(core);
  console.log("=== representative canaries (offline) ===");
  const canaryFailures = runCanariesOffline(canaries, core.validateBlocks);
  console.log("");
  if (canaryFailures.length > 0) {
    anyFailed = true;
  }

  if (anyFailed) {
    throw new Error(["pipeline-smoke offline validation failed", ...canaryFailures].join("\n"));
  }

  if ((flags.validateLive || (flags.post && !flags.postOnly)) && !flags.dryRun) {
    console.log("=== public blocks.validate canaries ===");
    await runPublicCanaries(canaries, evidenceContext);
    console.log("");
  }

  if (flags.post) {
    console.log("=== authenticated scratch-channel canaries ===");
    if (flags.dryRun) {
      for (const canary of canaries) {
        console.log(`  ${canary.name}: dry-run`);
      }
    } else {
      await runAuthenticatedCanaries(canaries, evidenceContext);
    }
    console.log("");
  } else if (flags.dryRun) {
    console.log("Dry-run has no effect without --post.");
  }

  console.log("pipeline-smoke: ok");
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason instanceof Error ? reason.message : reason);
  process.exit(1);
});

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
