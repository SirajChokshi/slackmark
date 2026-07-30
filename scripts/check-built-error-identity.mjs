#!/usr/bin/env node
/**
 * Cross-entry error identity check against built artifacts.
 *
 * `packages/core/tsdown.config.ts` builds each entry with `codeSplitting: false`, so
 * `dist/index.js`, `dist/renderers.js`, and `dist/slack.js` each carry their own copy of
 * the error classes. `instanceof` therefore returns false for an error that crosses an
 * entry boundary, which silently downgraded operation errors to content degradations.
 *
 * The package tests import from `src/`, where exactly one module instance exists, so they
 * cannot observe this. This check runs against `dist/` on purpose.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "packages/core/dist");
const NODE_DIST = path.join(ROOT, "packages/node-renderers/dist");
const PNG_HEADER = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const distIndex = await importDist("index.js");
const distIndexCopy = await import(
  `${pathToFileURL(path.join(DIST, "index.js")).href}?copy=attention`
);
const distSlack = await importDist("slack.js");
const distRenderers = await importDist("renderers.js");

const CORE_ENTRIES = [
  ["index.js", distIndex],
  ["slack.js", distSlack],
  ["renderers.js", distRenderers],
];

const failures = [];

// The premise. If these ever become true, the bundles started sharing one copy and the
// brand is no longer load-bearing — but the guards below must keep passing either way.
const separateBundleCopies = distIndex.OperationError !== Reflect.get(distSlack, "OperationError");

await checkUploaderOperationError();
await checkUploaderSlackUploadError();
checkRendererConfigurationError();
checkGuardsRejectForeignValues();
await checkCoreGuardMatrix();
await checkPrivateAttentionSentinelCrossesCopies();
await checkConversionRejectsOnUploadAbort();
await checkNodeRenderErrorCrossesEntries();
await checkBlockKitInvariantErrorCrossesBuilds();

if (failures.length > 0) {
  throw new Error(`check-built-error-identity failed:\n- ${failures.join("\n- ")}`);
}

process.stdout.write(
  `check-built-error-identity: ok (slackmark index/slack/renderers, slackmark-node ` +
    `index/renderers/puppeteer, private attention sentinel, react-blockkit esm/cjs${
      separateBundleCopies ? ", separate class copies confirmed" : ", single shared copy"
    })\n`,
);

/**
 * The parser safety sentinel is intentionally not public, but an injected
 * parser can still come from another installed or bundled Slackmark copy.
 */
async function checkPrivateAttentionSentinelCrossesCopies() {
  expect(
    distIndex.RemarkMarkdownParser !== distIndexCopy.RemarkMarkdownParser,
    "duplicate index modules shared one RemarkMarkdownParser, so this check proves nothing",
  );
  const source = "a* ".repeat(2_001);
  let result;
  let rejected;
  try {
    result = await distIndex
      .createConverter({ parser: new distIndexCopy.RemarkMarkdownParser() })
      .convert(source);
  } catch (error) {
    rejected = error;
  }
  expect(
    rejected === undefined,
    `cross-copy attention sentinel escaped total conversion as ${label(rejected)}`,
  );
  expect(
    result?.blocks[0]?.type === "markdown" && result.blocks[0].text === source,
    "cross-copy attention sentinel did not preserve source fallback",
  );
  expect(
    result?.degradations.some(
      (degradation) => degradation.details?.code === "attention_resolver_work_budget_exceeded",
    ) === true,
    "cross-copy attention sentinel did not emit resolver-work degradation",
  );
}

/** An abort raised inside `slackmark/slack` must be recognisable from `slackmark`. */
async function checkUploaderOperationError() {
  const error = await captureUploadError(() => {
    const controller = new AbortController();
    controller.abort();
    return { controller, fetch: async () => unreachable("fetch") };
  });
  expect(
    error?.name === "OperationAbortedError",
    `expected OperationAbortedError, got ${label(error)}`,
  );
  expect(
    distIndex.isOperationError(error) === true,
    "isOperationError() from dist/index.js did not recognise an abort thrown by dist/slack.js",
  );
  expect(
    distIndex.isConfigurationError(error) === false,
    "isConfigurationError() must not match an operation error",
  );
}

/** A Slack integration failure must be recognisable across the same boundary. */
async function checkUploaderSlackUploadError() {
  const error = await captureUploadError(() => ({
    controller: undefined,
    fetch: async () =>
      new Response(JSON.stringify({ ok: false, error: "invalid_auth" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  }));
  expect(error?.name === "SlackUploadError", `expected SlackUploadError, got ${label(error)}`);
  expect(
    distSlack.isSlackUploadError(error) === true,
    "isSlackUploadError() did not recognise its own entry's SlackUploadError",
  );
}

/** `slackmark/renderers` carries a third copy of ConfigurationError. */
function checkRendererConfigurationError() {
  let thrown;
  try {
    new distRenderers.KrokiRenderer({ baseUrl: "http://insecure.example" });
  } catch (error) {
    thrown = error;
  }
  expect(thrown !== undefined, "expected KrokiRenderer to reject a non-HTTPS baseUrl");
  expect(
    distIndex.isConfigurationError(thrown) === true,
    "isConfigurationError() from dist/index.js did not recognise a ConfigurationError from dist/renderers.js",
  );
}

/** The guards must not be fooled by look-alikes or hostile objects. */
function checkGuardsRejectForeignValues() {
  const impostor = new Error("not ours");
  impostor.name = "OperationError";
  expect(
    distIndex.isOperationError(impostor) === false,
    "isOperationError() matched a plain Error merely named OperationError",
  );
  const hostile = {
    get [Symbol.for("slackmark.error.operation")]() {
      throw new Error("hostile getter");
    },
  };
  let guardThrew = false;
  try {
    distIndex.isOperationError(hostile);
  } catch {
    guardThrew = true;
  }
  expect(guardThrew === false, "isOperationError() propagated a hostile getter");
  for (const value of [undefined, null, 0, "", {}, []]) {
    expect(
      distIndex.isOperationError(value) === false &&
        distIndex.isConfigurationError(value) === false,
      `guards matched non-error value ${JSON.stringify(value) ?? "undefined"}`,
    );
  }
}

/**
 * The behavioural regression. An abort raised inside the uploader must stop the
 * conversion, not become a content degradation.
 *
 * This goes through `convertWithContext`, the caller-supplied-context seam that
 * `slackmark-node` uses for every conversion. The high-level `convert()` happens to
 * survive because its operation scope races the same signal independently; on this seam
 * there is no such race, so `rethrowNonDegradationError` is the only thing standing
 * between an abort and a silently degraded result. Before the brand it resolved with
 * `{ from: "image.bytes", to: "skip", details: { code: "operation_aborted" } }`.
 */
async function checkConversionRejectsOnUploadAbort() {
  const controller = new AbortController();
  const uploader = new distSlack.FetchSlackUploader({
    token: "xoxb-not-a-real-token",
    fetch: async () => {
      controller.abort();
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw new DOMException("The operation was aborted.", "AbortError");
    },
  });
  const renderer = {
    id: "identity-probe",
    output: "bytes",
    canRender: ({ lang }) => lang === "probe",
    render: async () => ({
      kind: "bytes",
      data: PNG_HEADER,
      mimeType: "image/png",
      filename: "probe.png",
      altText: "probe",
    }),
  };

  const converter = distIndex.createConverter({ renderers: [renderer], uploader });
  let resolved;
  let rejected;
  try {
    resolved = await converter.convertWithContext("```probe\nx\n```", undefined, {
      signal: controller.signal,
      deadlineMs: undefined,
    });
  } catch (error) {
    rejected = error;
  }

  expect(
    resolved === undefined,
    `convertWithContext() resolved on an aborted upload instead of rejecting; degradations=${JSON.stringify(
      resolved?.degradations ?? [],
    )}`,
  );
  expect(
    distIndex.isOperationError(rejected) === true,
    `convertWithContext() rejected with ${label(rejected)} rather than an operation error`,
  );
  expect(
    rejected?.code === distIndex.OperationErrorCode.Aborted,
    `expected code ${distIndex.OperationErrorCode.Aborted}, got ${String(rejected?.code)}`,
  );

  // The high-level entry must keep rejecting too.
  let highLevel;
  const highLevelController = new AbortController();
  try {
    await distIndex.convert("```probe\nx\n```", {
      renderers: [renderer],
      uploader: new distSlack.FetchSlackUploader({
        token: "xoxb-not-a-real-token",
        fetch: async () => {
          highLevelController.abort();
          await new Promise((resolve) => setTimeout(resolve, 5));
          throw new DOMException("The operation was aborted.", "AbortError");
        },
      }),
      signal: highLevelController.signal,
    });
  } catch (error) {
    highLevel = error;
  }
  expect(
    distIndex.isOperationError(highLevel) === true,
    `convert() rejected with ${label(highLevel)} rather than an operation error`,
  );
}

/**
 * A guard nobody can reach is not a replacement for `instanceof` — but neither is a
 * guard nobody exercises. Each entry carries its own copy of the class *and* its own
 * copy of the guard, so every (minting entry, reading entry) pair is a distinct code
 * path. Asserting `typeof guard === "function"` proved the export existed and nothing
 * about whether it works, which is how a bundle-identity defect shipped twice, the
 * second time with a gate already watching for it.
 */
async function checkCoreGuardMatrix() {
  const abortFromSlack = await captureUploadError(() => {
    const controller = new AbortController();
    controller.abort();
    return { controller, fetch: async () => unreachable("fetch") };
  });
  const configurationFromRenderers = captureThrow(() => {
    new distRenderers.KrokiRenderer({ baseUrl: "http://insecure.example" });
  });
  const operationFromIndex = new distIndex.OperationAbortedError("minted by index.js");
  const configurationFromIndex = new distIndex.ConfigurationError("minted by index.js");

  checkGuardMatrix({
    packageName: "slackmark",
    guard: "isOperationError",
    className: "OperationError",
    brandKey: "slackmark.error.operation",
    readers: CORE_ENTRIES,
    matching: [
      ["slack.js (aborted upload)", abortFromSlack],
      ["index.js (constructed)", operationFromIndex],
    ],
    foreign: [
      ["a ConfigurationError from renderers.js", configurationFromRenderers],
      ["a ConfigurationError from index.js", configurationFromIndex],
    ],
  });

  checkGuardMatrix({
    packageName: "slackmark",
    guard: "isConfigurationError",
    className: "ConfigurationError",
    brandKey: "slackmark.error.configuration",
    readers: CORE_ENTRIES,
    matching: [
      ["renderers.js (insecure baseUrl)", configurationFromRenderers],
      ["index.js (constructed)", configurationFromIndex],
    ],
    foreign: [
      ["an OperationError from slack.js", abortFromSlack],
      ["an OperationError from index.js", operationFromIndex],
    ],
  });
}

/**
 * One guard, read from every entry that exports it, against every error every other
 * entry can mint — plus the values a brand check has to survive: a look-alike named
 * like the real class, an object whose brand property throws, and non-objects.
 */
function checkGuardMatrix({ packageName, guard, className, brandKey, readers, matching, foreign }) {
  const lookAlike = new Error("not ours");
  lookAlike.name = className;
  const hostile = {
    get [Symbol.for(brandKey)]() {
      throw new Error("hostile getter");
    },
  };
  const rejected = [
    ...foreign,
    [`a plain Error named ${className}`, lookAlike],
    ...[undefined, null, 0, "", {}, []].map((value) => [
      `the non-error ${JSON.stringify(value) ?? "undefined"}`,
      value,
    ]),
  ];

  for (const [readerName, reader] of readers) {
    const where = `${guard}() from ${packageName} ${readerName}`;
    const fn = Reflect.get(reader, guard);
    if (typeof fn !== "function") {
      failures.push(`${packageName} ${readerName} does not export ${guard}()`);
      continue;
    }
    for (const [origin, error] of matching) {
      expect(fn(error) === true, `${where} did not recognise the error minted by ${origin}`);
    }
    for (const [description, value] of rejected) {
      expect(fn(value) === false, `${where} matched ${description}`);
    }
    let threw = false;
    try {
      fn(hostile);
    } catch {
      threw = true;
    }
    expect(threw === false, `${where} propagated a hostile brand getter`);
  }
}

/**
 * The same defect, one package over.
 *
 * `slackmark-node` splits its entries the same way, and its renderers are structurally
 * guaranteed to cross a boundary: `KatexRenderer`/`MermaidRenderer` ship from
 * `/renderers` while the `PuppeteerRenderRuntime` that throws at them ships from
 * `/puppeteer`. With `instanceof` there, a structured runtime failure was rewritten as a
 * bare `render_failed`, losing `stage` and flipping `retryable` — which also silently
 * removed the documented way to tell backpressure apart from a genuine render failure.
 */
async function checkNodeRenderErrorCrossesEntries() {
  const nodeIndex = await importNodeDist("index.js");
  const nodeRenderers = await importNodeDist("renderers.js");
  const nodePuppeteer = await importNodeDist("puppeteer.js");

  const operation = { signal: new AbortController().signal, deadlineMs: undefined };
  // A launch that stays pending keeps every job resident, so the queue fills and the
  // runtime rejects with the structured admission failure this check is about. Holding
  // the reject lets the launch be settled afterwards: the runtime arms a launch-deadline
  // timer that is only cleared when the launch settles, and until then it holds the
  // event loop open — which used to leave this script idling for its full ten seconds
  // after every assertion had already passed.
  let launchesFailFast = false;
  const heldLaunches = new Set();
  const runtime = new nodePuppeteer.PuppeteerRenderRuntime({
    launcher: {
      launch: () =>
        new Promise((_resolve, reject) => {
          if (launchesFailFast) {
            reject(new Error("launch released by check-built-error-identity"));
            return;
          }
          heldLaunches.add(reject);
        }),
    },
    concurrency: 1,
    maxQueueSize: 1,
  });
  void runtime.run({ run: async () => undefined }, operation).catch(() => undefined);
  void runtime.run({ run: async () => undefined }, operation).catch(() => undefined);

  let direct;
  try {
    await runtime.run({ run: async () => undefined }, operation);
  } catch (error) {
    direct = error;
  }
  expect(
    direct?.code === nodeIndex.NodeRenderErrorCode.QueueFull,
    `expected the runtime to reject with queue_full, got ${label(direct)}`,
  );
  expect(
    nodeIndex.isNodeRenderError(direct) === true,
    "isNodeRenderError() from slackmark-node did not recognise an error thrown by slackmark-node/puppeteer",
  );

  const renderer = new nodeRenderers.KatexRenderer({
    runtime,
    assets: { loadCss: async () => "", loadScript: async () => "" },
  });
  let throughRenderer;
  try {
    await renderer.render({ lang: "math", source: "x^2", altText: "x^2" }, operation);
  } catch (error) {
    throughRenderer = error;
  }
  expect(
    throughRenderer?.code === nodeIndex.NodeRenderErrorCode.QueueFull,
    `a renderer from /renderers rewrote a structured failure from /puppeteer: expected queue_full, got ${String(
      throughRenderer?.code,
    )}`,
  );
  expect(
    throughRenderer?.stage === nodeIndex.NodeRenderStage.Admission,
    `expected stage ${nodeIndex.NodeRenderStage.Admission}, got ${String(throughRenderer?.stage)}`,
  );
  expect(
    throughRenderer?.retryable === true,
    `expected retryable to survive the entry boundary, got ${String(throughRenderer?.retryable)}`,
  );

  // An error `/renderers` raises without `/puppeteer` being involved at all, so the
  // matrix has a sample minted by each of the three entries.
  const sourceLimited = new nodeRenderers.MermaidRenderer({
    runtime: { run: async () => unreachable("runtime") },
    assets: { loadScript: async () => "" },
    maxSourceChars: 4,
  });
  const fromRenderers = await captureRejection(() =>
    sourceLimited.render({ lang: "mermaid", source: "x".repeat(64), altText: "x" }, operation),
  );
  expect(
    fromRenderers?.code === nodeIndex.NodeRenderErrorCode.SourceLimit,
    `expected /renderers to raise source_limit on its own, got ${label(fromRenderers)}`,
  );

  checkGuardMatrix({
    packageName: "slackmark-node",
    guard: "isNodeRenderError",
    className: "NodeRenderError",
    brandKey: "slackmark.error.nodeRender",
    readers: [
      ["index.js", nodeIndex],
      ["renderers.js", nodeRenderers],
      ["puppeteer.js", nodePuppeteer],
    ],
    matching: [
      ["puppeteer.js (queue full)", direct],
      ["renderers.js (source limit)", fromRenderers],
      [
        "index.js (constructed)",
        new nodeIndex.NodeRenderError(nodeIndex.NodeRenderErrorCode.RenderFailed, "minted"),
      ],
    ],
    foreign: [["an OperationError from slackmark", new distIndex.OperationAbortedError("m")]],
  });

  // Release every held launch, and make any launch a queued job starts on the way out
  // fail immediately, so no deadline timer is left armed.
  launchesFailFast = true;
  for (const reject of heldLaunches) {
    reject(new Error("launch released by check-built-error-identity"));
  }
  heldLaunches.clear();
}

async function captureUploadError(setup) {
  const { controller, fetch: fetcher } = setup();
  const uploader = new distSlack.FetchSlackUploader({
    token: "xoxb-not-a-real-token",
    fetch: fetcher,
  });
  try {
    await uploader.upload(
      {
        kind: "bytes",
        data: PNG_HEADER,
        mimeType: "image/png",
        filename: "probe.png",
        altText: "probe",
      },
      { signal: controller?.signal, deadlineMs: undefined },
    );
  } catch (error) {
    return error;
  }
  return undefined;
}

/**
 * The same defect, one package further out — with a different boundary.
 *
 * `react-blockkit` ships an ESM build and a CJS build instead of split entries, and a
 * consumer can load both. Each build carries its own copy of BlockKitInvariantError, so
 * `instanceof` is false across them.
 */
async function checkBlockKitInvariantErrorCrossesBuilds() {
  const reactDist = path.join(ROOT, "packages/react-renderer/dist");
  const esm = await import(pathToFileURL(path.join(reactDist, "index.js")).href);
  const require = createRequire(pathToFileURL(path.join(reactDist, "index.cjs")).href);
  const cjs = require(path.join(reactDist, "index.cjs"));

  expect(
    esm.BlockKitInvariantError !== cjs.BlockKitInvariantError,
    "the ESM and CJS builds shared one BlockKitInvariantError, so this check proves nothing",
  );

  const details = { code: "invalid_type", path: "blocks[0]" };
  checkGuardMatrix({
    packageName: "react-blockkit",
    guard: "isBlockKitInvariantError",
    className: "BlockKitInvariantError",
    brandKey: "slackmark.error.blockKitInvariant",
    readers: [
      ["dist/index.js (esm)", esm],
      ["dist/index.cjs (cjs)", cjs],
    ],
    matching: [
      ["the ESM build", new esm.BlockKitInvariantError("boom", details)],
      ["the CJS build", new cjs.BlockKitInvariantError("boom", details)],
    ],
    foreign: [["an OperationError from slackmark", new distIndex.OperationAbortedError("m")]],
  });
}

function captureThrow(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

async function captureRejection(run) {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

async function importDist(entry) {
  return import(pathToFileURL(path.join(DIST, entry)).href);
}

async function importNodeDist(entry) {
  return import(pathToFileURL(path.join(NODE_DIST, entry)).href);
}

function expect(condition, message) {
  if (condition !== true) {
    failures.push(message);
  }
}

function label(value) {
  if (value === undefined) {
    return "no error";
  }
  return value instanceof Error ? `${value.name}: ${value.message}` : String(value);
}

function unreachable(what) {
  throw new Error(`${what} should not have been reached`);
}
