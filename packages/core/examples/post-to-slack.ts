/**
 * Complete, hardened version of the Getting started flow: convert markdown,
 * then post it with `fetch` — no Slack SDK.
 *
 * The docs excerpt the `#region` spans below. Editing this file without
 * resyncing the pages fails `pnpm check:node-doc-snippets`.
 */
import { convert, type Block, type UploadReceipt } from "slackmark";

const POST_TIMEOUT_MS = 10_000;

// #region envelope
/** Everything the post needs, captured before the network call. */
export interface PreparedPost {
  readonly channel: string;
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
  readonly receipts: ReadonlyArray<UploadReceipt>;
}

export class PostError extends Error {
  readonly prepared: PreparedPost;
  /** True when the post may or may not have landed: a timeout, or a lost response. */
  readonly ambiguous: boolean;
  readonly status: number | undefined;

  constructor(
    prepared: PreparedPost,
    options: { readonly cause: unknown; readonly ambiguous: boolean; readonly status?: number },
  ) {
    super("chat.postMessage failed", { cause: options.cause });
    this.name = "PostError";
    this.prepared = prepared;
    this.ambiguous = options.ambiguous;
    this.status = options.status;
  }
}
// #endregion envelope

// #region post
export async function postMarkdown(
  markdown: string,
  botToken: string,
  channel: string,
): Promise<PreparedPost> {
  const result = await convert(markdown);
  const prepared: PreparedPost = {
    channel,
    blocks: result.blocks,
    text: result.text,
    receipts: result.receipts,
  };
  await postPrepared(prepared, botToken);
  return prepared;
}
// #endregion post

async function postPrepared(prepared: PreparedPost, botToken: string): Promise<void> {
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
    if (!response.ok || !isSlackOk(payload)) {
      throw new PostError(prepared, {
        cause: new Error("Slack rejected chat.postMessage"),
        ambiguous: false,
        status: response.status,
      });
    }
  } catch (cause) {
    if (cause instanceof PostError) throw cause;
    throw new PostError(prepared, { cause, ambiguous: true });
  }
}

function isSlackOk(payload: unknown): boolean {
  return typeof payload === "object" && payload !== null && "ok" in payload && payload.ok === true;
}
