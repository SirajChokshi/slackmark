// Throwing from `finally` below is deliberate: a close failure must not be
// swallowed, and pairing it with the primary error is the whole point. Disabled
// at file scope so the rule pragma stays out of the excerpt the docs render.
// oxlint-disable no-unsafe-finally

/**
 * Complete, hardened version of the Rasterize content quickstart: rasterize
 * Mermaid and display math through Chromium, upload the images, post with
 * `fetch`, and shut the converter down without losing either error.
 *
 * Run with SLACK_BOT_TOKEN and SLACK_CHANNEL_ID set. The docs excerpt the
 * `#region` spans below.
 */
import { FetchSlackUploader } from "slackmark/slack";
import type { Block, UploadReceipt } from "slackmark";
import { createNodeConverter } from "slackmark-node";

const CONVERT_TIMEOUT_MS = 30_000;
const POST_TIMEOUT_MS = 10_000;
const CLOSE_TIMEOUT_MS = 5_000;

export interface PreparedSlackPost {
  readonly channel: string;
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
  readonly receipts: ReadonlyArray<UploadReceipt>;
}

export class SlackPostError extends Error {
  readonly prepared: PreparedSlackPost;
  /** True when the post may or may not have landed: a timeout, or a lost response. */
  readonly ambiguous: boolean;
  readonly status: number | undefined;

  constructor(
    prepared: PreparedSlackPost,
    options: { readonly cause: unknown; readonly ambiguous: boolean; readonly status?: number },
  ) {
    super("chat.postMessage failed", { cause: options.cause });
    this.name = "SlackPostError";
    this.prepared = prepared;
    this.ambiguous = options.ambiguous;
    this.status = options.status;
  }
}

const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");

const markdown = `# Report

\`\`\`mermaid
flowchart LR
  Agent --> Slack
\`\`\`

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$`;

// #region converter
const converter = createNodeConverter({
  uploader: new FetchSlackUploader({ token }),
});
// #endregion converter

// #region close
let primaryError: unknown;
try {
  const result = await converter.convert(markdown, { timeoutMs: CONVERT_TIMEOUT_MS });
  await postPrepared(token, {
    channel,
    blocks: result.blocks,
    text: result.text,
    receipts: result.receipts,
  });
} catch (error) {
  primaryError = error;
  throw error;
} finally {
  try {
    await converter.close({ behavior: "drain", timeoutMs: CLOSE_TIMEOUT_MS });
  } catch (closeError) {
    if (primaryError !== undefined) {
      throw new AggregateError([primaryError, closeError], "Operation and close both failed");
    }
    throw closeError;
  }
}
// #endregion close

async function postPrepared(botToken: string, prepared: PreparedSlackPost): Promise<void> {
  try {
    const response = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        authorization: `Bearer ${botToken}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        channel: prepared.channel,
        blocks: prepared.blocks,
        text: prepared.text,
      }),
      signal: AbortSignal.timeout(POST_TIMEOUT_MS),
    });
    const payload: unknown = await response.json();
    const ok =
      typeof payload === "object" && payload !== null && "ok" in payload && payload.ok === true;
    if (!response.ok || !ok) {
      throw new SlackPostError(prepared, {
        cause: new Error("Slack rejected chat.postMessage"),
        ambiguous: false,
        status: response.status,
      });
    }
  } catch (cause) {
    if (cause instanceof SlackPostError) throw cause;
    throw new SlackPostError(prepared, { cause, ambiguous: true });
  }
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
  return value;
}
