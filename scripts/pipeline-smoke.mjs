#!/usr/bin/env node
/**
 * SlackMark → Slack Block Kit pipeline smoke test (offline validate + optional live post).
 *
 * Requires a built `slackmark` package first:
 *   pnpm -r build
 */
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(__dirname, "fixtures");
const CORE_DIST = path.join(ROOT, "packages/core/dist/index.js");

const FIXTURE_NAMES = ["kitchen-sink.md", "huge-split.md", "hostile.md"];

const HELP = `pipeline-smoke.mjs — offline Block Kit validation + optional live Slack post

Usage:
  node scripts/pipeline-smoke.mjs              Offline: convert fixtures, validate blocks
  node scripts/pipeline-smoke.mjs --post         Also post each fixture to Slack (needs env)
  node scripts/pipeline-smoke.mjs --post --dry-run  Post path without network (no token needed)

Environment (--post only, unless --dry-run):
  SLACK_BOT_TOKEN   Bot token with chat:write scope
  SLACK_CHANNEL_ID  Channel ID to post into

Exit status:
  Non-zero when offline validation fails OR (with --post) when any live
  fixture post fails. The chart-cap and emoji-fallback probes are
  exploratory and never affect the exit status.

Build first:
  pnpm -r build
`;

function parseArgs(argv) {
  const flags = { post: false, dryRun: false, help: false };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg === "--post") flags.post = true;
    else if (arg === "--dry-run") flags.dryRun = true;
    else {
      console.error(`Unknown argument: ${arg}`);
      console.error("Run with --help for usage.");
      process.exit(2);
    }
  }
  return flags;
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function assertCoreBuilt() {
  try {
    await access(CORE_DIST);
  } catch {
    console.error("The slackmark build output at packages/core/dist is missing.");
    console.error("Build the workspace first:  pnpm -r build");
    process.exit(1);
  }
}

async function loadCore() {
  // Windows absolute paths (C:\...) are not valid ESM specifiers — dynamic
  // import needs a file:// URL there; harmless everywhere else.
  return import(pathToFileURL(CORE_DIST).href);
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

function makePieChartBlock(title) {
  return {
    type: "data_visualization",
    title,
    chart: {
      type: "pie",
      segments: [
        { label: "A", value: 1 },
        { label: "B", value: 2 },
      ],
    },
  };
}

function chartCapProbeBlocks() {
  return [makePieChartBlock("Probe 1"), makePieChartBlock("Probe 2"), makePieChartBlock("Probe 3")];
}

function requireSlackEnv() {
  const token = process.env["SLACK_BOT_TOKEN"];
  const channel = process.env["SLACK_CHANNEL_ID"];
  if (!token || !channel) {
    console.error("Live post mode requires SLACK_BOT_TOKEN and SLACK_CHANNEL_ID.");
    console.error("The bot token must include the chat:write scope.");
    process.exit(1);
  }
  return { token, channel };
}

/**
 * @param {{ token: string, channel: string }} creds
 * @param {{ blocks: unknown[], text: string, label: string }} payload
 */
async function slackPostMessage(creds, payload) {
  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({
      channel: creds.channel,
      blocks: payload.blocks,
      text: payload.text,
    }),
  });
  const body = await res.json();
  return body;
}

function blockTypesFromBlocks(blocks) {
  return blocks.map((b) =>
    typeof b === "object" && b !== null && "type" in b ? String(b.type) : "?",
  );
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
    messages,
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

/**
 * Posts every message of a fixture report. Returns the number of FAILED
 * posts so live mode can gate the process exit status on them.
 */
async function postFixtureMessages(creds, report, dryRun) {
  let failures = 0;
  for (let i = 0; i < report.messages.length; i++) {
    const msg = report.messages[i];
    if (!msg) continue;
    const label = `${report.name} #${String(i + 1)}`;
    if (dryRun) {
      console.log(`  [dry-run] would post ${label} (${String(msg.blocks.length)} blocks)`);
    } else {
      const body = await slackPostMessage(creds, {
        blocks: msg.blocks,
        text: msg.text,
        label,
      });
      const ok = body.ok === true;
      console.log(`  post ${label}: ok=${String(ok)} ts=${String(body.ts ?? "—")}`);
      if (!ok) {
        failures += 1;
        console.log("  Slack error payload:");
        console.log(JSON.stringify(body, null, 2));
        console.log(`  block types: ${blockTypesFromBlocks(msg.blocks).join(", ")}`);
      }
      await sleep(1000);
    }
  }
  return failures;
}

async function runChartCapProbe(creds, dryRun) {
  console.log("--- chart-cap probe (3 data_visualization pie blocks in one message) ---");
  const blocks = chartCapProbeBlocks();
  const text = "Chart cap probe: three pie charts in one message";
  if (dryRun) {
    console.log("  [dry-run] would post chart-cap probe (3 data_visualization blocks)");
    console.log("  Outcome: unknown (dry-run — run --post without --dry-run against a workspace)");
    console.log("");
    return { ok: true, dryRun: true };
  }
  const body = await slackPostMessage(creds, { blocks, text, label: "chart-cap-probe" });
  const chartCount = blocks.filter((b) => b.type === "data_visualization").length;
  console.log(`  posted ${String(chartCount)} chart blocks; Slack ok=${String(body.ok === true)}`);
  if (body.ok === true) {
    console.log(
      `  Outcome: Slack ACCEPTED ${String(chartCount)} charts in one message (ts=${String(body.ts ?? "—")})`,
    );
    console.log("  Note: community cap-of-2 claim NOT reproduced on this workspace/message.");
  } else {
    console.log("  Slack error payload:");
    console.log(JSON.stringify(body, null, 2));
    console.log(`  block types in probe: ${blockTypesFromBlocks(blocks).join(", ")}`);
    if (body.error === "invalid_blocks") {
      console.log(
        "  Outcome: Slack REJECTED the 3-chart message — supports the ≤2 charts per message hypothesis.",
      );
    } else {
      console.log(`  Outcome: probe failed with error=${String(body.error)} (see payload above).`);
    }
  }
  console.log("");
  return body;
}

async function runEmojiFallbackProbe(creds, dryRun) {
  console.log("--- emoji-fallback probe (unknown emoji element name in rich_text) ---");
  const blocks = [
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "text", text: "emoji fallback probe: " },
            { type: "emoji", name: "slackmark_probe_nonexistent_emoji" },
            { type: "text", text: " end" },
          ],
        },
      ],
    },
  ];
  const text = "Emoji fallback probe: unknown emoji element name";
  if (dryRun) {
    console.log("  [dry-run] would post 1 rich_text block with an unknown emoji name");
    console.log("  Outcome: unknown (dry-run — run --post without --dry-run against a workspace)");
    console.log("");
    return { ok: true, dryRun: true };
  }
  const body = await slackPostMessage(creds, { blocks, text, label: "emoji-fallback-probe" });
  if (body.ok === true) {
    console.log(
      `  Outcome: Slack ACCEPTED the unknown emoji name (ts=${String(body.ts ?? "—")}) — expect literal :name: fallback in the channel. Liberal conversion is safe.`,
    );
  } else {
    console.log("  Slack error payload:");
    console.log(JSON.stringify(body, null, 2));
    console.log(
      `  Outcome: Slack REJECTED the unknown emoji name (error=${String(body.error)}) — liberal conversion needs revisiting.`,
    );
  }
  console.log("");
  return body;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(HELP);
    return;
  }

  await assertCoreBuilt();
  const core = await loadCore();
  const fixtures = await loadFixtures();

  console.log("=== pipeline-smoke (offline validation) ===");
  console.log("");

  /** @type {Awaited<ReturnType<typeof runFixtureOffline>>[]} */
  const reports = [];
  let anyFailed = false;
  let livePostFailures = 0;

  for (const fixture of fixtures) {
    const report = await runFixtureOffline(fixture, core);
    reports.push(report);
    printFixtureReport(report);
    if (report.failed) anyFailed = true;
  }

  if (flags.post) {
    console.log("=== live Slack post (--post) ===");
    console.log("");
    const dryRun = flags.dryRun;
    /** @type {{ token: string, channel: string }} */
    let creds = { token: "", channel: "" };
    if (dryRun) {
      console.log("Dry-run: skipping chat.postMessage (no token required).");
      console.log("");
    } else {
      creds = requireSlackEnv();
    }

    for (const report of reports) {
      if (report.failed) {
        console.log(`Skipping post for ${report.name} (offline validation failed).`);
        continue;
      }
      console.log(`Posting ${report.name} (${String(report.messageCount)} message(s))…`);
      livePostFailures += await postFixtureMessages(creds, report, dryRun);
      if (!dryRun) await sleep(1000);
    }

    // Exploratory by design: each probe's outcome (accept vs reject) is the
    // data point, so they never gate the exit status.
    await runChartCapProbe(creds, dryRun);
    await runEmojiFallbackProbe(creds, dryRun);
  }

  if (anyFailed) {
    console.error("pipeline-smoke: FAILED (validation issues and/or convert rejected)");
  }
  if (livePostFailures > 0) {
    console.error(`pipeline-smoke: FAILED (${String(livePostFailures)} live Slack post(s) failed)`);
  }
  if (anyFailed || livePostFailures > 0) {
    process.exit(1);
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
