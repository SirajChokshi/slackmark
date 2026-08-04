#!/usr/bin/env node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

import { build } from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const requireFromNodeRenderers = createRequire(
  path.join(ROOT, "packages/node-renderers/package.json"),
);
const puppeteer = requireFromNodeRenderers("puppeteer");
const FIXTURES = path.join(ROOT, "packages/core/test/conformance");
const RUNNER = path.join(FIXTURES, "run-runtime.mjs");
const WORKERD_PORT = 18_787;
/** Bound browser evaluation independently of Puppeteer's page defaults. */
const BROWSER_EVALUATION_TIMEOUT_MS = 30_000;
/** Keep the intentional never-resolving regression probe cheap. */
const BROWSER_TIMEOUT_PROBE_MS = 50;
/** Fail the regression promptly if the timeout implementation is removed. */
const BROWSER_TIMEOUT_PROBE_GUARD_MS = 1_000;
/** Cap each readiness probe: a hung request must not wedge the whole run. */
const WORKERD_PROBE_TIMEOUT_MS = 1_000;
/** How long a signalled workerd gets to exit before the signal is escalated. */
const WORKERD_EXIT_GRACE_MS = 2_000;

/** Every runtime's conformance result, keyed by runtime name. */
const results = new Map();
results.set("node", resultFrom("node", process.execPath, [RUNNER]));
results.set("bun", resultFrom("bun", localBinary("bun"), [RUNNER]));
results.set("deno", resultFrom("deno", localBinary("deno"), ["run", "--allow-read", RUNNER]));

const temporary = await mkdtemp(path.join(ROOT, ".conformance-"));
try {
  const browserBundle = path.join(temporary, "browser-bundle.mjs");
  await build({
    bundle: true,
    entryPoints: [path.join(FIXTURES, "browser-entry.mjs")],
    format: "iife",
    logLevel: "silent",
    outfile: browserBundle,
    platform: "browser",
    target: ["es2023"],
  });
  const browserTimeoutProbe = path.join(temporary, "browser-timeout-probe.mjs");
  await writeFile(
    browserTimeoutProbe,
    `globalThis.slackmarkConformanceResult = new Promise((resolve) => {
  globalThis.addEventListener("slackmark-conformance-never", () => resolve(undefined), {
    once: true
  });
});
`,
    "utf8",
  );
  results.set(
    "browser",
    parseResult("browser", await runBrowser(browserBundle, browserTimeoutProbe)),
  );

  const workerdBundle = path.join(temporary, "workerd-worker.mjs");
  await build({
    bundle: true,
    entryPoints: [path.join(FIXTURES, "workerd-worker.mjs")],
    format: "iife",
    logLevel: "silent",
    outfile: workerdBundle,
    mainFields: ["module", "main"],
    platform: "neutral",
    target: ["es2023"],
  });
  const configPath = path.join(temporary, "workerd.capnp");
  await writeFile(
    configPath,
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (
      name = "main",
      worker = (
        compatibilityDate = "2026-07-24",
        serviceWorkerScript = embed "workerd-worker.mjs"
      )
    )
  ],
  sockets = [
    (name = "http", address = "127.0.0.1:${String(WORKERD_PORT)}", http = (), service = "main")
  ]
);
`,
    "utf8",
  );
  results.set("workerd", parseResult("workerd", await runWorkerd(configPath)));
} finally {
  await rm(temporary, { force: true, recursive: true });
}

assertRuntimesAgree(results);

const digest = results.get("node").digest;
process.stdout.write(
  `built-conformance: ok (${[...results.keys()].join(", ")} agree on ${digest}; ` +
    `browser timeout path rejects)\n`,
);

function localBinary(name) {
  return path.join(ROOT, "node_modules/.bin", name);
}

function resultFrom(name, command, args) {
  const finished = spawnSync(command, args, { cwd: ROOT, encoding: "utf8" });
  if (finished.status !== 0) {
    throw new Error(`${name} conformance failed:\n${finished.stdout}${finished.stderr}`);
  }
  return parseResult(name, finished.stdout);
}

function parseResult(name, stdout) {
  const line = stdout.trim().split("\n").at(-1) ?? "";
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    throw new Error(`${name} did not emit conformance JSON:\n${stdout}`);
  }
  if (
    typeof parsed.digest !== "string" ||
    typeof parsed.graphemeProbe !== "string" ||
    !Array.isArray(parsed.cases) ||
    !Array.isArray(parsed.compressionCases) ||
    !Array.isArray(parsed.errorCases)
  ) {
    throw new Error(`${name} conformance result carries no digest: ${line}`);
  }
  return parsed;
}

async function runBrowser(bundlePath, timeoutProbePath) {
  const browser = await puppeteer.launch({
    args: ["--no-sandbox"],
    headless: true,
    protocolTimeout: BROWSER_EVALUATION_TIMEOUT_MS,
    timeout: BROWSER_EVALUATION_TIMEOUT_MS,
  });
  try {
    const result = await evaluateBrowserBundle(browser, bundlePath, BROWSER_EVALUATION_TIMEOUT_MS);
    await assertBrowserTimeout(browser, timeoutProbePath);
    return JSON.stringify(result);
  } finally {
    await browser.close();
  }
}

async function evaluateBrowserBundle(browser, bundlePath, timeoutMs) {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ path: bundlePath });
    const evaluation = page.evaluate(async () => {
      const pending = Reflect.get(globalThis, "slackmarkConformanceResult");
      if (pending === undefined) {
        throw new Error("Browser bundle did not publish a conformance result");
      }
      return await pending;
    });
    return await raceBrowserEvaluation(evaluation, timeoutMs);
  } finally {
    // Closing the target aborts an evaluation left pending when the host-side
    // deadline wins the race.
    if (!page.isClosed()) {
      await page.close();
    }
  }
}

async function raceBrowserEvaluation(evaluation, timeoutMs) {
  let timer;
  const expiry = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(browserTimeoutMessage(timeoutMs)));
    }, timeoutMs);
  });
  try {
    return await Promise.race([evaluation, expiry]);
  } finally {
    clearTimeout(timer);
  }
}

async function assertBrowserTimeout(browser, timeoutProbePath) {
  const expectedMessage = browserTimeoutMessage(BROWSER_TIMEOUT_PROBE_MS);
  let guardTimer;
  const guard = new Promise((_, reject) => {
    guardTimer = setTimeout(() => {
      reject(new Error("Browser timeout regression did not reject promptly"));
    }, BROWSER_TIMEOUT_PROBE_GUARD_MS);
  });
  try {
    await Promise.race([
      evaluateBrowserBundle(browser, timeoutProbePath, BROWSER_TIMEOUT_PROBE_MS),
      guard,
    ]);
  } catch (error) {
    if (error instanceof Error && error.message === expectedMessage) {
      return;
    }
    throw new Error("Browser timeout regression failed with an unexpected error", {
      cause: error,
    });
  } finally {
    clearTimeout(guardTimer);
  }
  throw new Error("Browser timeout regression unexpectedly completed");
}

function browserTimeoutMessage(timeoutMs) {
  return `Browser conformance timed out after ${String(timeoutMs)}ms`;
}

/**
 * The property this harness exists to prove. Running every runtime only shows that
 * none of them threw; identical input must also produce identical output, so a
 * runtime whose Unicode, regex or URL behaviour differs has to fail here.
 */
function assertRuntimesAgree(byRuntime) {
  const digests = new Map([...byRuntime].map(([name, result]) => [name, result.digest]));
  if (new Set(digests.values()).size === 1) {
    return;
  }
  const summary = [...digests].map(([name, value]) => `${name}=${value}`).join(" ");
  throw new Error(`runtime output diverged: ${summary}\n${divergenceDetail(byRuntime)}`);
}

/** Name the first corpus case the runtimes disagree about, with its seed. */
function divergenceDetail(byRuntime) {
  const corpus = firstArrayDivergence(byRuntime, "cases");
  if (corpus !== undefined) {
    const seed = corpus.reference[1].seedBase + corpus.index;
    return (
      `first divergence at corpus case ${String(corpus.index)} (seed 0x${seed.toString(16)}): ` +
      formatArrayDivergence(corpus, "cases") +
      "\nreproduce with: node -e \"import('./packages/core/test/conformance/corpus.mjs')" +
      `.then((m) => console.log(m.corpusCase(${String(seed)})))"`
    );
  }
  const compression = firstArrayDivergence(byRuntime, "compressionCases");
  if (compression !== undefined) {
    return (
      `first compressed-renderer divergence at case ${String(compression.index)}: ` +
      formatArrayDivergence(compression, "compressionCases")
    );
  }
  const errors = firstArrayDivergence(byRuntime, "errorCases");
  if (errors !== undefined) {
    return (
      `first error-shape divergence at case ${String(errors.index)}: ` +
      formatArrayDivergence(errors, "errorCases")
    );
  }
  const graphemeDigests = new Map(
    [...byRuntime].map(([name, result]) => [name, result.graphemeProbe]),
  );
  if (new Set(graphemeDigests.values()).size > 1) {
    const summary = [...graphemeDigests].map(([name, value]) => `${name}=${value}`).join(" ");
    return `fixed grapheme-boundary probe diverged: ${summary}`;
  }
  return "case digests all match, so runtime result metadata diverged";
}

function firstArrayDivergence(byRuntime, field) {
  const [reference, ...others] = [...byRuntime];
  const caseCount = Math.max(
    reference[1][field].length,
    ...others.map(([, result]) => result[field].length),
  );
  for (let index = 0; index < caseCount; index += 1) {
    const disagreeing = others.filter(
      ([, result]) => result[field][index] !== reference[1][field][index],
    );
    if (disagreeing.length > 0) {
      return { reference, disagreeing, index };
    }
  }
  return undefined;
}

function formatArrayDivergence(divergence, field) {
  const referenceValue = divergence.reference[1][field][divergence.index];
  return (
    `${divergence.reference[0]}=${String(referenceValue)} vs ` +
    divergence.disagreeing
      .map(([name, result]) => `${name}=${String(result[field][divergence.index])}`)
      .join(" ")
  );
}

async function runWorkerd(configPath) {
  const workerd = spawn(
    path.join(
      ROOT,
      "node_modules/workerd/bin",
      process.platform === "win32" ? "workerd.exe" : "workerd",
    ),
    ["serve", configPath],
    { cwd: path.dirname(configPath), stdio: ["ignore", "ignore", "pipe"] },
  );
  let stderr = "";
  workerd.stderr.setEncoding("utf8");
  workerd.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  // Subscribe before the first await. Checking `exitCode` and only then calling
  // `once("exit")` loses the event for a process that exits in between, and the
  // wait never returns.
  let exited = false;
  const exit = new Promise((resolve) => {
    workerd.once("exit", () => {
      exited = true;
      resolve();
    });
  });
  try {
    let lastError;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (exited) {
        throw new Error(`workerd exited before it served a request\n${stderr}`);
      }
      try {
        const response = await fetch(`http://127.0.0.1:${String(WORKERD_PORT)}/`, {
          signal: AbortSignal.timeout(WORKERD_PROBE_TIMEOUT_MS),
        });
        // Drain the body even on success: an unread response holds its socket
        // open, which keeps this process alive after the work is done.
        const body = await response.text();
        if (!response.ok) {
          throw new Error(body);
        }
        return body;
      } catch (error) {
        lastError = error;
        await sleep(25);
      }
    }
    throw new Error(`workerd conformance did not start: ${String(lastError)}\n${stderr}`);
  } finally {
    await stopWorkerd(workerd, exit, () => exited);
  }
}

/**
 * Stop workerd without ever waiting unboundedly. A child that ignores or is slow
 * to honour SIGTERM used to hang this script forever, which in CI burns a runner
 * until the platform timeout — so the signal escalates to SIGKILL, and even that
 * wait is bounded.
 */
async function stopWorkerd(workerd, exit, hasExited) {
  for (const signal of ["SIGTERM", "SIGKILL"]) {
    if (hasExited()) {
      return;
    }
    workerd.kill(signal);
    await raceExit(exit, WORKERD_EXIT_GRACE_MS);
  }
  if (!hasExited()) {
    process.stderr.write(
      `warning: workerd (pid ${String(workerd.pid)}) survived SIGKILL; not waiting further\n`,
    );
  }
}

/** Wait for `exit`, but never longer than `ms`, and leave no timer behind. */
async function raceExit(exit, ms) {
  let timer;
  const expiry = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([exit, expiry]);
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
