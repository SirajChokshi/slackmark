#!/usr/bin/env node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

import { build } from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const FIXTURES = path.join(ROOT, "packages/core/test/conformance");
const WORKERD_PORT = 18_787;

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
  try {
    let lastError;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${String(WORKERD_PORT)}/`);
        if (!response.ok) {
          throw new Error(await response.text());
        }
        return;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
    throw new Error(`workerd conformance did not start: ${String(lastError)}\n${stderr}`);
  } finally {
    if (workerd.exitCode === null) {
      workerd.kill("SIGTERM");
      await new Promise((resolve) => {
        workerd.once("exit", resolve);
      });
    }
  }
}
