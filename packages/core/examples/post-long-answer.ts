/**
 * Complete, hardened version of the splitting flow in "Long content and
 * splitting": convert one long answer into several messages and post them into
 * a single thread, stopping cleanly at the first failure.
 *
 * Standalone on purpose — a reader copies this one file. The docs excerpt the
 * `#region` spans below.
 */
import { convertToMessages, type ConversionMessage, type UploadReceipt } from "slackmark";

const POST_TIMEOUT_MS = 10_000;

export interface PreparedBatch {
  readonly channel: string;
  readonly messages: ReadonlyArray<ConversionMessage>;
  readonly receipts: ReadonlyArray<UploadReceipt>;
}

/**
 * Posting several messages is not atomic. `failedIndex` is where to resume:
 * messages before it are already in the channel.
 */
export class BatchPostError extends Error {
  readonly prepared: PreparedBatch;
  readonly failedIndex: number;
  readonly threadTs: string | undefined;
  readonly ambiguous: boolean;

  constructor(
    prepared: PreparedBatch,
    failedIndex: number,
    options: {
      readonly cause: unknown;
      readonly threadTs: string | undefined;
      readonly ambiguous: boolean;
    },
  ) {
    super(`chat.postMessage failed on message ${String(failedIndex)}`, { cause: options.cause });
    this.name = "BatchPostError";
    this.prepared = prepared;
    this.failedIndex = failedIndex;
    this.threadTs = options.threadTs;
    this.ambiguous = options.ambiguous;
  }
}

// #region split
export async function postLongAnswer(
  markdown: string,
  botToken: string,
  channel: string,
): Promise<PreparedBatch> {
  const { messages, receipts } = await convertToMessages(markdown, { overflow: "split" });
  const prepared: PreparedBatch = { channel, messages, receipts };
  await postBatch(prepared, botToken);
  return prepared;
}
// #endregion split

// #region thread
/** Keeps continuation messages in one thread; stops at the first failure. */
async function postBatch(prepared: PreparedBatch, botToken: string): Promise<void> {
  let threadTs: string | undefined;
  for (const [index, message] of prepared.messages.entries()) {
    const ts = await postOne(prepared, index, message, threadTs, botToken);
    threadTs ??= ts;
  }
}
// #endregion thread

async function postOne(
  prepared: PreparedBatch,
  index: number,
  message: ConversionMessage,
  threadTs: string | undefined,
  botToken: string,
): Promise<string | undefined> {
  let response: Response;
  try {
    response = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        authorization: `Bearer ${botToken}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        channel: prepared.channel,
        blocks: message.blocks,
        text: message.text,
        thread_ts: threadTs,
      }),
      signal: AbortSignal.timeout(POST_TIMEOUT_MS),
    });
  } catch (cause) {
    // A timeout or a lost response is ambiguous: this message may already be in
    // the channel. Reconcile before resuming when duplicates are unacceptable.
    throw new BatchPostError(prepared, index, { cause, threadTs, ambiguous: true });
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !isSlackOk(payload)) {
    throw new BatchPostError(prepared, index, {
      cause: new Error("Slack rejected chat.postMessage"),
      threadTs,
      ambiguous: false,
    });
  }
  return typeof payload === "object" &&
    payload !== null &&
    "ts" in payload &&
    typeof payload.ts === "string"
    ? payload.ts
    : undefined;
}

function isSlackOk(payload: unknown): boolean {
  return typeof payload === "object" && payload !== null && "ok" in payload && payload.ok === true;
}
