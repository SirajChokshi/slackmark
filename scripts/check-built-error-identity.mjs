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
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "packages/core/dist");
const PNG_HEADER = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const distIndex = await importDist("index.js");
const distSlack = await importDist("slack.js");
const distRenderers = await importDist("renderers.js");

const failures = [];

// The premise. If these ever become true, the bundles started sharing one copy and the
// brand is no longer load-bearing — but the guards below must keep passing either way.
const separateBundleCopies = distIndex.OperationError !== Reflect.get(distSlack, "OperationError");

await checkUploaderOperationError();
await checkUploaderSlackUploadError();
checkRendererConfigurationError();
checkGuardsRejectForeignValues();
await checkConversionRejectsOnUploadAbort();

if (failures.length > 0) {
  throw new Error(`check-built-error-identity failed:\n- ${failures.join("\n- ")}`);
}

process.stdout.write(
  `check-built-error-identity: ok (index/slack/renderers${
    separateBundleCopies ? ", separate class copies confirmed" : ", single shared copy"
  })\n`,
);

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

async function importDist(entry) {
  return import(pathToFileURL(path.join(DIST, entry)).href);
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
