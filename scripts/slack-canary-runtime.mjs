import { createHash } from "node:crypto";

const BLOCKS_VALIDATE_URL = "https://slack.com/api/blocks.validate";
const SLACK_API_URL = "https://slack.com/api";
const REQUEST_TIMEOUT_MS = 10_000;
const REQUEST_MAX_ATTEMPTS = 3;
const REQUEST_MAX_RETRY_AFTER_MS = 60_000;
const REQUEST_PACE_MS = 1_000;
const SECRET_NAMES = ["SLACK_CANARY_BOT_TOKEN", "SLACK_CANARY_CHANNEL_ID"];

export function wireBlocks(blocks) {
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
    pending.push(...(Array.isArray(value) ? value : Object.values(value)));
  }
  return JSON.parse(JSON.stringify(blocks));
}

export function assertNoCanarySecrets(environment = process.env) {
  const exposed = SECRET_NAMES.filter((name) => {
    const value = environment[name];
    return typeof value === "string" && value.length > 0;
  });
  if (exposed.length > 0) {
    throw new Error(
      `Packed/build process received forbidden canary secret env: ${exposed.join(", ")}`,
    );
  }
}

export async function requestSlack(url, init, options = {}) {
  const runtime = resolveRuntime(options);
  const retryPolicy = options.retryPolicy ?? "safe";
  let lastNetworkError;

  for (let attempt = 1; attempt <= REQUEST_MAX_ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = await runtime.fetch(url, {
        ...init,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      lastNetworkError = error;
      if (retryPolicy === "post") {
        throw ambiguousSlackError(networkErrorName(error));
      }
      if (attempt === REQUEST_MAX_ATTEMPTS) {
        break;
      }
      await runtime.sleep(defaultBackoffMs(attempt));
      continue;
    }

    if (retryPolicy === "post" && response.status >= 500) {
      throw ambiguousSlackError(`HTTP ${String(response.status)}`);
    }

    if (response.status === 429) {
      if (attempt === REQUEST_MAX_ATTEMPTS) {
        return { status: response.status, body: { ok: false, error: "ratelimited" } };
      }
      await runtime.sleep(retryDelayMs(response, attempt));
      continue;
    }

    let body;
    try {
      body = await readSlackBody(response, retryPolicy);
    } catch (error) {
      if (retryPolicy === "post") {
        throw error;
      }
      if (attempt === REQUEST_MAX_ATTEMPTS) {
        throw new Error(
          `Slack response body failed after ${String(REQUEST_MAX_ATTEMPTS)} attempts: ${errorMessage(error)}`,
        );
      }
      await runtime.sleep(defaultBackoffMs(attempt));
      continue;
    }

    const rateLimited = isRecord(body) && body["error"] === "ratelimited";
    const transient = rateLimited || (retryPolicy === "safe" && response.status >= 500);
    if (!transient || attempt === REQUEST_MAX_ATTEMPTS) {
      return { status: response.status, body };
    }
    await runtime.sleep(retryDelayMs(response, attempt));
  }

  throw new Error(
    `Slack request failed after ${String(REQUEST_MAX_ATTEMPTS)} attempts: ${networkErrorName(lastNetworkError)}`,
  );
}

export async function runPublicCanaries(cases, context, options = {}) {
  const runtime = resolveRuntime(options);
  const failures = [];
  for (const canary of cases) {
    try {
      const blocks = wireBlocks(canary.blocks);
      const response = await requestSlack(
        BLOCKS_VALIDATE_URL,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ blocks: JSON.stringify(blocks) }),
        },
        runtime,
      );
      const evidence = {
        ...evidenceFor(canary, blocks, context, runtime),
        endpoint: BLOCKS_VALIDATE_URL,
        method: "blocks.validate",
        http_status: response.status,
        response: response.body,
      };
      runtime.log(JSON.stringify(evidence));
      if (!isSlackOk(response.body)) {
        throw new Error(`blocks.validate rejected ${canary.name}`);
      }
    } catch (error) {
      failures.push(`${canary.name}: ${errorMessage(error)}`);
      runtime.log(`  ${canary.name}: FAILED`);
    }
    await runtime.sleep(REQUEST_PACE_MS);
  }
  if (failures.length > 0) {
    throw new Error(`blocks.validate failures:\n${failures.join("\n")}`);
  }
}

export async function runAuthenticatedCanaries(cases, context, options = {}) {
  const runtime = resolveRuntime(options);
  const credentials = requireCanaryEnv(runtime.environment);
  const marker = `${runtime.environment["GITHUB_RUN_ID"] ?? "local"}-${runtime.environment["GITHUB_RUN_ATTEMPT"] ?? "1"}`;
  const failures = [];

  for (const canary of cases) {
    const blocks = wireBlocks(canary.blocks);
    const markerText = `[slackmark-canary ${marker} ${canary.name}]`;
    const evidence = {
      ...evidenceFor(canary, blocks, context, runtime),
      endpoint: `${SLACK_API_URL}/chat.postMessage`,
      method: "chat.postMessage",
      workspace_class: "scratch",
    };
    let timestamp;

    try {
      const posted = await requestSlack(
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
        { ...runtime, retryPolicy: "post" },
      );
      if (!isSlackOk(posted.body)) {
        runtime.log(
          JSON.stringify({ ...evidence, accepted: false, error: slackErrorCode(posted.body) }),
        );
        throw new Error(authenticatedSlackError(posted.status, posted.body));
      }
      timestamp = readSlackTimestamp(posted.body);
      if (timestamp === undefined) {
        throw ambiguousSlackError("accepted response omitted valid timestamp");
      }
      runtime.log(JSON.stringify({ ...evidence, accepted: true }));
    } catch (error) {
      if (isAmbiguousSlackError(error)) {
        try {
          const removed = await reconcileOrphanedCanary(credentials, markerText, runtime);
          runtime.log(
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
          await deleteCanaryMessage(credentials, timestamp, runtime);
          runtime.log(JSON.stringify({ ...evidence, cleanup: "deleted" }));
        } catch (error) {
          failures.push(`${canary.name} cleanup: ${errorMessage(error)}`);
          runtime.log(JSON.stringify({ ...evidence, cleanup: "failed" }));
        }
      }
    }
    await runtime.sleep(REQUEST_PACE_MS);
  }

  if (failures.length > 0) {
    throw new Error(`authenticated canary failures:\n${failures.join("\n")}`);
  }
}

async function readSlackBody(response, retryPolicy) {
  let text;
  try {
    text = await response.text();
  } catch (error) {
    if (retryPolicy === "post") {
      throw ambiguousSlackError(`response body read failed: ${networkErrorName(error)}`);
    }
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    if (retryPolicy === "post") {
      throw ambiguousSlackError("response body was not JSON");
    }
    throw new Error("Slack response body was not JSON");
  }
}

async function reconcileOrphanedCanary(credentials, markerText, runtime) {
  const history = await requestSlack(
    `${SLACK_API_URL}/conversations.history`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${credentials.token}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ channel: credentials.channel, limit: 15 }),
    },
    runtime,
  );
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
    validSlackTimestamp(message["ts"])
      ? [message["ts"]]
      : [],
  );
  for (const timestamp of timestamps) {
    await deleteCanaryMessage(credentials, timestamp, runtime);
  }
  return timestamps.length;
}

async function deleteCanaryMessage(credentials, timestamp, runtime) {
  const removed = await requestSlack(
    `${SLACK_API_URL}/chat.delete`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${credentials.token}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ channel: credentials.channel, ts: timestamp }),
    },
    runtime,
  );
  if (
    !isSlackOk(removed.body) &&
    (!isRecord(removed.body) || removed.body["error"] !== "message_not_found")
  ) {
    throw new Error(authenticatedSlackError(removed.status, removed.body));
  }
}

function resolveRuntime(options) {
  return {
    fetch: options.fetch ?? globalThis.fetch,
    sleep: options.sleep ?? defaultSleep,
    now: options.now ?? (() => new Date().toISOString()),
    log: options.log ?? console.log,
    environment: options.environment ?? process.env,
    retryPolicy: options.retryPolicy,
  };
}

function evidenceFor(canary, blocks, context, runtime) {
  return {
    canary: canary.name,
    artifact: context.artifact,
    commit: context.commit,
    payload_sha256: createHash("sha256").update(JSON.stringify(blocks)).digest("hex"),
    observed_at: runtime.now(),
  };
}

function requireCanaryEnv(environment) {
  return {
    token: requiredEnvironment(environment, "SLACK_CANARY_BOT_TOKEN"),
    channel: requiredEnvironment(environment, "SLACK_CANARY_CHANNEL_ID"),
  };
}

function requiredEnvironment(environment, name) {
  const value = environment[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
  if (value !== value.trim()) {
    throw new Error(`${name} must not include surrounding whitespace`);
  }
  return value;
}

function retryDelayMs(response, attempt) {
  const header = response.headers.get("retry-after");
  if (header !== null) {
    const milliseconds = Number(header) * 1_000;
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

function defaultSleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function ambiguousSlackError(reason) {
  const error = new Error(`Slack request outcome is ambiguous: ${reason}`);
  error.name = "SlackAmbiguousPostError";
  return error;
}

function isAmbiguousSlackError(error) {
  return error instanceof Error && error.name === "SlackAmbiguousPostError";
}

function validSlackTimestamp(value) {
  return typeof value === "string" && /^[0-9]+\.[0-9]+$/u.test(value);
}

function readSlackTimestamp(value) {
  return isRecord(value) && validSlackTimestamp(value["ts"]) ? value["ts"] : undefined;
}

function authenticatedSlackError(status, value) {
  return `HTTP ${String(status)} ${JSON.stringify({ ok: false, error: slackErrorCode(value) })}`;
}

function slackErrorCode(value) {
  return isRecord(value) && typeof value["error"] === "string" ? value["error"] : "unknown_error";
}

function networkErrorName(error) {
  return error instanceof Error ? error.name : "unknown network error";
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function isSlackOk(value) {
  return isRecord(value) && value["ok"] === true;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
