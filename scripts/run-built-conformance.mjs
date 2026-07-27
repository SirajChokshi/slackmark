#!/usr/bin/env node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

import { build } from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const FIXTURES = path.join(ROOT, "packages/core/test/conformance");
const WORKERD_PORT = 18_787;
/** Cap each readiness probe: a hung request must not wedge the whole run. */
const WORKERD_PROBE_TIMEOUT_MS = 1_000;
/** How long a signalled workerd gets to exit before the signal is escalated. */
const WORKERD_EXIT_GRACE_MS = 2_000;

const nodeResult = spawnSync(process.execPath, [path.join(FIXTURES, "run-runtime.mjs")], {
  cwd: ROOT,
  encoding: "utf8",
});
if (nodeResult.status !== 0) {
  throw new Error(nodeResult.stdout + nodeResult.stderr);
}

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
  await runWorkerd(configPath);
} finally {
  await rm(temporary, { force: true, recursive: true });
}

process.stdout.write("built-conformance: ok (node, browser bundle, workerd)\n");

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
        return;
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
