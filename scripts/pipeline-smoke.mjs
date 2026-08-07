#!/usr/bin/env node
/**
 * SlackMark → Block Kit smoke test (offline, public validation, optional scratch post).
 *
 * Requires a built `slackmark` package first:
 *   pnpm -r build
 */
import { access, readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(__dirname, "fixtures");
const DEFAULT_CORE_ENTRY = path.join(ROOT, "packages/core/dist/index.js");
const BLOCKS_VALIDATE_URL = "https://slack.com/api/blocks.validate";
const SLACK_API_URL = "https://slack.com/api";
const REQUEST_TIMEOUT_MS = 10_000;
const REQUEST_MAX_ATTEMPTS = 3;
const REQUEST_MAX_RETRY_AFTER_MS = 60_000;
const REQUEST_PACE_MS = 1_000;

const FIXTURE_NAMES = ["kitchen-sink.md", "huge-split.md", "hostile.md"];

const HELP = `pipeline-smoke.mjs — offline, public, and optional authenticated Slack validation

Usage:
  node scripts/pipeline-smoke.mjs
      Convert fixtures and representative canaries; validate offline.
  node scripts/pipeline-smoke.mjs --validate-live
      Also call public blocks.validate with bounded backoff.
  node scripts/pipeline-smoke.mjs --post
      Publicly validate, post canaries to a scratch channel, then delete them.
  node scripts/pipeline-smoke.mjs --post --dry-run
      Exercise authenticated canary preparation without network or credentials.
  node scripts/pipeline-smoke.mjs --core-entry /path/to/dist/index.js
      Run the same checks against an installed packed artifact.
  node scripts/pipeline-smoke.mjs --artifact-label slackmark@0.6.5
      Label retained public/authenticated evidence with the tested artifact.

Environment (--post only, unless --dry-run):
  SLACK_CANARY_BOT_TOKEN   Scratch-app bot token with chat:write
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

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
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

function wireBlocks(blocks) {
  const pending = [...blocks];
  const visited = new Set();
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new Error("Canary payload contains a non-finite number");
    }
    if (typeof value !== "object" || value === null || visited.has(value)) {
      continue;
    }
    visited.add(value);
    if (Array.isArray(value)) {
      pending.push(...value);
    } else {
      pending.push(...Object.values(value));
    }
  }
  return JSON.parse(JSON.stringify(blocks));
}

function evidenceFor(canary, blocks, context) {
  return {
    canary: canary.name,
    artifact: context.artifact,
    commit: context.commit,
    payload_sha256: createHash("sha256").update(JSON.stringify(blocks)).digest("hex"),
    observed_at: new Date().toISOString(),
  };
}

function requireCanaryEnv() {
  return {
    token: requiredEnvironment("SLACK_CANARY_BOT_TOKEN"),
    channel: requiredEnvironment("SLACK_CANARY_CHANNEL_ID"),
  };
}

function requiredEnvironment(name) {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
  if (value !== value.trim()) {
    throw new Error(`${name} must not include surrounding whitespace`);
  }
  return value;
}

async function slackRequest(url, init, retryPolicy = "safe") {
  let lastNetworkError;
  for (let attempt = 1; attempt <= REQUEST_MAX_ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      lastNetworkError = error;
      if (retryPolicy === "rate-limit-only") {
        throw ambiguousSlackError(networkErrorName(error));
      }
      if (attempt === REQUEST_MAX_ATTEMPTS) {
        break;
      }
      await sleep(defaultBackoffMs(attempt));
      continue;
    }
    const body = await readSlackBody(response);
    const rateLimited =
      response.status === 429 || (isRecord(body) && body["error"] === "ratelimited");
    const transient = rateLimited || (retryPolicy === "safe" && response.status >= 500);
    if (!transient || attempt === REQUEST_MAX_ATTEMPTS) {
      return { status: response.status, body };
    }
    await sleep(retryDelayMs(response, attempt));
  }
  throw new Error(
    `Slack request failed after ${String(REQUEST_MAX_ATTEMPTS)} attempts: ${networkErrorName(lastNetworkError)}`,
  );
}

async function readSlackBody(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, error: "non_json_response", status: response.status };
  }
}

function retryDelayMs(response, attempt) {
  const header = response.headers.get("retry-after");
  if (header !== null) {
    const seconds = Number(header);
    const milliseconds = seconds * 1_000;
    if (
      Number.isFinite(milliseconds) &&
      milliseconds >= 0 &&
      milliseconds <= REQUEST_MAX_RETRY_AFTER_MS
    ) {
      return milliseconds;
    }
    throw new Error("Slack Retry-After exceeded the bounded canary wait");
  }
  return defaultBackoffMs(attempt);
}

function defaultBackoffMs(attempt) {
  return Math.min(2 ** attempt * 1_000, 16_000);
}

function networkErrorName(error) {
  return error instanceof Error ? error.name : "unknown network error";
}

function ambiguousSlackError(reason) {
  const error = new Error(`Slack request outcome is ambiguous: ${reason}`);
  error.name = "SlackAmbiguousPostError";
  return error;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSlackOk(value) {
  return isRecord(value) && value["ok"] === true;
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

async function runPublicCanaries(cases, context) {
  const failures = [];
  for (const canary of cases) {
    try {
      const blocks = wireBlocks(canary.blocks);
      const response = await slackRequest(BLOCKS_VALIDATE_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ blocks: JSON.stringify(blocks) }),
      });
      const evidence = {
        ...evidenceFor(canary, blocks, context),
        endpoint: BLOCKS_VALIDATE_URL,
        method: "blocks.validate",
        http_status: response.status,
        response: response.body,
      };
      console.log(JSON.stringify(evidence));
      if (!isSlackOk(response.body)) {
        throw new Error(`blocks.validate rejected ${canary.name}`);
      }
    } catch (error) {
      failures.push(`${canary.name}: ${errorMessage(error)}`);
      console.log(`  ${canary.name}: FAILED`);
    }
    await sleep(REQUEST_PACE_MS);
  }
  if (failures.length > 0) {
    throw new Error(`blocks.validate failures:\n${failures.join("\n")}`);
  }
}

async function runAuthenticatedCanaries(cases, dryRun, context) {
  if (dryRun) {
    for (const canary of cases) {
      console.log(`  ${canary.name}: dry-run`);
    }
    return;
  }

  const credentials = requireCanaryEnv();
  const marker = `${process.env["GITHUB_RUN_ID"] ?? "local"}-${process.env["GITHUB_RUN_ATTEMPT"] ?? "1"}`;
  const failures = [];
  for (const canary of cases) {
    const blocks = wireBlocks(canary.blocks);
    const markerText = `[slackmark-canary ${marker} ${canary.name}]`;
    const evidence = {
      ...evidenceFor(canary, blocks, context),
      endpoint: `${SLACK_API_URL}/chat.postMessage`,
      method: "chat.postMessage",
      workspace_class: "scratch",
    };
    let timestamp;
    try {
      const posted = await slackRequest(
        `${SLACK_API_URL}/chat.postMessage`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${credentials.token}`,
            "content-type": "application/json; charset=utf-8",
          },
          body: JSON.stringify({
            channel: credentials.channel,
            blocks,
            text: `${markerText} ${canary.text}`,
            unfurl_links: false,
            unfurl_media: false,
          }),
        },
        "rate-limit-only",
      );
      if (posted.status >= 500) {
        throw ambiguousSlackError(`HTTP ${String(posted.status)}`);
      }
      if (!isSlackOk(posted.body)) {
        console.log(
          JSON.stringify({
            ...evidence,
            accepted: false,
            error: slackErrorCode(posted.body),
          }),
        );
        throw new Error(authenticatedSlackError(posted.status, posted.body));
      }
      timestamp = readSlackTimestamp(posted.body);
      if (timestamp === undefined) {
        throw ambiguousSlackError("accepted response omitted timestamp");
      }
      console.log(JSON.stringify({ ...evidence, accepted: true }));
    } catch (error) {
      if (error instanceof Error && error.name === "SlackAmbiguousPostError") {
        try {
          const removed = await reconcileOrphanedCanary(credentials, markerText);
          console.log(
            JSON.stringify({ ...evidence, accepted: removed > 0, orphan_cleanup: removed }),
          );
          if (removed === 0) {
            failures.push(`${canary.name} post: ${error.message}; no marked orphan found`);
          }
        } catch (cleanupError) {
          failures.push(
            `${canary.name} post: ${error.message}; orphan cleanup: ${errorMessage(cleanupError)}`,
          );
        }
      } else {
        failures.push(`${canary.name} post: ${errorMessage(error)}`);
      }
    } finally {
      if (timestamp !== undefined) {
        try {
          await deleteCanaryMessage(credentials, timestamp);
          console.log(JSON.stringify({ ...evidence, cleanup: "deleted" }));
        } catch (error) {
          failures.push(`${canary.name} cleanup: ${errorMessage(error)}`);
          console.log(JSON.stringify({ ...evidence, cleanup: "failed" }));
        }
      }
    }
    await sleep(REQUEST_PACE_MS);
  }
  if (failures.length > 0) {
    throw new Error(`authenticated canary failures:\n${failures.join("\n")}`);
  }
}

async function reconcileOrphanedCanary(credentials, markerText) {
  const history = await slackRequest(`${SLACK_API_URL}/conversations.history`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${credentials.token}`,
      "content-type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({ channel: credentials.channel, limit: 15 }),
  });
  if (!isSlackOk(history.body)) {
    throw new Error(authenticatedSlackError(history.status, history.body));
  }
  const messages =
    isRecord(history.body) && Array.isArray(history.body["messages"])
      ? history.body["messages"]
      : [];
  const timestamps = messages.flatMap((message) =>
    isRecord(message) &&
    typeof message["text"] === "string" &&
    message["text"].includes(markerText) &&
    typeof message["ts"] === "string"
      ? [message["ts"]]
      : [],
  );
  for (const timestamp of timestamps) {
    await deleteCanaryMessage(credentials, timestamp);
  }
  return timestamps.length;
}

async function deleteCanaryMessage(credentials, timestamp) {
  const removed = await slackRequest(`${SLACK_API_URL}/chat.delete`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${credentials.token}`,
      "content-type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({
      channel: credentials.channel,
      ts: timestamp,
    }),
  });
  if (
    !isSlackOk(removed.body) &&
    (!isRecord(removed.body) || removed.body["error"] !== "message_not_found")
  ) {
    throw new Error(authenticatedSlackError(removed.status, removed.body));
  }
}

function readSlackTimestamp(value) {
  return isRecord(value) && typeof value["ts"] === "string" ? value["ts"] : undefined;
}

function slackErrorCode(value) {
  return isRecord(value) && typeof value["error"] === "string" ? value["error"] : "unknown_error";
}

function authenticatedSlackError(status, value) {
  const safe = {
    ok: false,
    error: slackErrorCode(value),
  };
  return `HTTP ${String(status)} ${JSON.stringify(safe)}`;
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
  const fixtures = await loadFixtures();
  const evidenceContext = {
    artifact: flags.artifactLabel,
    commit: process.env["GITHUB_SHA"] ?? "local",
  };

  console.log("=== pipeline-smoke (offline validation) ===");
  console.log("");

  let anyFailed = false;
  for (const fixture of fixtures) {
    const report = await runFixtureOffline(fixture, core);
    printFixtureReport(report);
    if (report.failed) {
      anyFailed = true;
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

  if ((flags.validateLive || flags.post) && !flags.dryRun) {
    console.log("=== public blocks.validate canaries ===");
    await runPublicCanaries(canaries, evidenceContext);
    console.log("");
  }

  if (flags.post) {
    console.log("=== authenticated scratch-channel canaries ===");
    await runAuthenticatedCanaries(canaries, flags.dryRun, evidenceContext);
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
