import assert from "node:assert/strict";
import test from "node:test";

import {
  assertNoCanarySecrets,
  requestSlack,
  runAuthenticatedCanaries,
} from "./slack-canary-runtime.mjs";

const TOKEN = "xoxb-canary-secret";
const CHANNEL = "C-canary-secret";
const MARKER = "[slackmark-canary run-1 case]";
const CANARY = {
  name: "case",
  blocks: [{ type: "section", text: { type: "plain_text", text: "canary" } }],
  text: "canary",
};
const CONTEXT = { artifact: "slackmark@test", commit: "commit" };

test("safe requests retry network failures and deterministic rate limits", async () => {
  const network = fakeRuntime([new Error("offline"), response(200, { ok: true })]);
  const recovered = await requestSlack("https://example.test", {}, network.options);
  assert.deepEqual(recovered.body, { ok: true });
  assert.equal(network.calls.length, 2);
  assert.deepEqual(network.sleeps, [2_000]);

  const limited = fakeRuntime([
    response(429, { ok: false, error: "ratelimited" }, { "retry-after": "3" }),
    response(200, { ok: true }),
  ]);
  await requestSlack("https://example.test", {}, limited.options);
  assert.equal(limited.calls.length, 2);
  assert.deepEqual(limited.sleeps, [3_000]);
});

test("authenticated 429 backs off once, then posts and deletes", async () => {
  const runtime = fakeRuntime([
    response(429, { ok: false, error: "ratelimited" }, { "retry-after": "2" }),
    response(200, { ok: true, ts: "111.222" }),
    response(200, { ok: true }),
  ]);

  await runAuthenticatedCanaries([CANARY], CONTEXT, runtime.options);

  assert.equal(callsTo(runtime, "chat.postMessage"), 2);
  assert.equal(callsTo(runtime, "chat.delete"), 1);
  assert.deepEqual(runtime.sleeps, [2_000, 1_000]);
});

for (const [name, postOutcome] of [
  ["network failure", new Error("connection reset")],
  ["HTTP 5xx", response(503, { ok: false, error: "server_error" })],
  ["body read failure", response(200, undefined, {}, new Error("body reset"))],
  ["HTTP 200 non-JSON", response(200, "accepted but unreadable")],
  ["missing timestamp", response(200, { ok: true })],
  ["invalid timestamp", response(200, { ok: true, ts: "invalid" })],
]) {
  test(`${name} reconciles one marked post without reposting`, async () => {
    const runtime = fakeRuntime([
      postOutcome,
      response(200, {
        ok: true,
        messages: [{ text: `${MARKER} canary`, ts: "123.456" }],
      }),
      response(200, { ok: true }),
    ]);

    await runAuthenticatedCanaries([CANARY], CONTEXT, runtime.options);

    assert.equal(callsTo(runtime, "chat.postMessage"), 1);
    assert.equal(callsTo(runtime, "conversations.history"), 1);
    assert.equal(callsTo(runtime, "chat.delete"), 1);
    assert.doesNotMatch(runtime.output(), /xoxb-canary-secret|C-canary-secret/u);
  });
}

test("history no-match fails exactly and never reposts", async () => {
  const runtime = fakeRuntime([
    new Error("connection reset"),
    response(200, { ok: true, messages: [] }),
  ]);

  await assert.rejects(runAuthenticatedCanaries([CANARY], CONTEXT, runtime.options), (error) => {
    return (
      error.message ===
      "authenticated canary failures:\ncase post: Slack request outcome is ambiguous: Error; no marked orphan found"
    );
  });
  assert.equal(callsTo(runtime, "chat.postMessage"), 1);
  assert.equal(callsTo(runtime, "conversations.history"), 1);
});

test("history errors fail exactly without leaking secrets", async () => {
  const runtime = fakeRuntime([
    new Error("connection reset"),
    response(200, { ok: false, error: "missing_scope" }),
  ]);

  let message = "";
  await assert.rejects(runAuthenticatedCanaries([CANARY], CONTEXT, runtime.options), (error) => {
    message = error.message;
    return (
      message ===
      'authenticated canary failures:\ncase post: Slack request outcome is ambiguous: Error; orphan cleanup: HTTP 200 {"ok":false,"error":"missing_scope"}'
    );
  });
  assert.doesNotMatch(`${message}\n${runtime.output()}`, /xoxb-canary-secret|C-canary-secret/u);
  assert.equal(callsTo(runtime, "chat.postMessage"), 1);
});

test("known timestamp delete success and failure are deterministic", async () => {
  const success = fakeRuntime([
    response(200, { ok: true, ts: "111.222" }),
    response(200, { ok: true }),
  ]);
  await runAuthenticatedCanaries([CANARY], CONTEXT, success.options);
  assert.equal(callsTo(success, "chat.delete"), 1);

  const failure = fakeRuntime([
    response(200, { ok: true, ts: "111.222" }),
    response(200, { ok: false, error: "cant_delete_message" }),
  ]);
  await assert.rejects(runAuthenticatedCanaries([CANARY], CONTEXT, failure.options), (error) => {
    return (
      error.message ===
      'authenticated canary failures:\ncase cleanup: HTTP 200 {"ok":false,"error":"cant_delete_message"}'
    );
  });
});

test("definite post rejection fails without history, delete, or secret leakage", async () => {
  const runtime = fakeRuntime([response(200, { ok: false, error: "invalid_blocks" })]);
  let message = "";
  await assert.rejects(runAuthenticatedCanaries([CANARY], CONTEXT, runtime.options), (error) => {
    message = error.message;
    return (
      message ===
      'authenticated canary failures:\ncase post: HTTP 200 {"ok":false,"error":"invalid_blocks"}'
    );
  });
  assert.equal(callsTo(runtime, "chat.postMessage"), 1);
  assert.equal(callsTo(runtime, "conversations.history"), 0);
  assert.equal(callsTo(runtime, "chat.delete"), 0);
  assert.doesNotMatch(`${message}\n${runtime.output()}`, /xoxb-canary-secret|C-canary-secret/u);
});

test("packed/build env assertion rejects either canary secret by name only", () => {
  assert.doesNotThrow(() => assertNoCanarySecrets({}));
  assert.throws(
    () => assertNoCanarySecrets({ SLACK_CANARY_BOT_TOKEN: TOKEN }),
    /forbidden canary secret env: SLACK_CANARY_BOT_TOKEN/u,
  );
  assert.throws(
    () =>
      assertNoCanarySecrets({
        SLACK_CANARY_BOT_TOKEN: TOKEN,
        SLACK_CANARY_CHANNEL_ID: CHANNEL,
      }),
    /SLACK_CANARY_BOT_TOKEN, SLACK_CANARY_CHANNEL_ID/u,
  );
});

function fakeRuntime(outcomes) {
  const pending = [...outcomes];
  const calls = [];
  const sleeps = [];
  const logs = [];
  return {
    calls,
    sleeps,
    output: () => logs.join("\n"),
    options: {
      environment: {
        SLACK_CANARY_BOT_TOKEN: TOKEN,
        SLACK_CANARY_CHANNEL_ID: CHANNEL,
        GITHUB_RUN_ID: "run",
        GITHUB_RUN_ATTEMPT: "1",
      },
      fetch: async (url, init) => {
        calls.push({ url, init });
        const outcome = pending.shift();
        if (outcome instanceof Error) throw outcome;
        if (outcome === undefined) throw new Error("No fake response remains");
        return outcome;
      },
      sleep: async (milliseconds) => {
        sleeps.push(milliseconds);
      },
      now: () => "2026-08-07T00:00:00.000Z",
      log: (line) => {
        logs.push(line);
      },
    },
  };
}

function response(status, body, headers = {}, textError) {
  return {
    status,
    headers: {
      get(name) {
        return headers[name.toLowerCase()] ?? null;
      },
    },
    async text() {
      if (textError !== undefined) throw textError;
      return typeof body === "string" ? body : JSON.stringify(body);
    },
  };
}

function callsTo(runtime, method) {
  return runtime.calls.filter((call) => call.url.endsWith(`/${method}`)).length;
}
