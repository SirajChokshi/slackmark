#!/usr/bin/env node
// Opt-in deep fuzz campaign.
//
// `pnpm verify` runs a bounded slice of the invariants in
// packages/core/test/fuzz.test.ts so the default suite stays fast. This widens
// the seed space for a deliberate, longer run — nightly, before a release, or
// when chasing something. It executes the same assertions, so anything it finds
// reproduces in the normal suite from the seed in the failure message.
//
//   pnpm fuzz                  # 5000 documents from the default seed
//   pnpm fuzz 20000            # 20000 documents
//   pnpm fuzz 20000 12345      # 20000 documents from seed 12345
import { spawnSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const CORE = path.join(ROOT, "packages/core");
const DEFAULT_DOCUMENTS = 5000;

const [documentsArg, seedArg] = process.argv.slice(2);
const documents = parsePositiveInt("documents", documentsArg, DEFAULT_DOCUMENTS);
const seed = seedArg === undefined ? undefined : parsePositiveInt("seed", seedArg, 0);

function parsePositiveInt(label, raw, fallback) {
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer, got ${raw}`);
  }
  return value;
}

const env = { ...process.env, SLACKMARK_FUZZ_DOCUMENTS: String(documents) };
if (seed !== undefined) {
  env.SLACKMARK_FUZZ_SEED = String(seed);
}

process.stdout.write(
  `fuzz campaign: ${String(documents)} documents${seed === undefined ? "" : ` from seed ${String(seed)}`}\n`,
);

// pnpm keeps each package's dependencies local, so vitest is under packages/core.
// No timeout: a campaign is expected to run long, and the caller chose the size.
// testTimeout=0 disables it: the bounded suite fits vitest's default, a campaign
// sized by the caller does not, and a timeout here would report as a fake defect.
const result = spawnSync(
  path.join(CORE, "node_modules/.bin/vitest"),
  ["run", "fuzz", "--testTimeout=0"],
  { cwd: CORE, env, stdio: "inherit" },
);

if (result.error !== undefined && result.error !== null) {
  throw result.error;
}
process.exit(result.status ?? 1);
