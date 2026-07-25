import { WebClient } from "@slack/web-api";
import { FetchSlackUploader } from "slackmark/slack";
import type { Block, UploadReceipt } from "slackmark";
import { createNodeConverter } from "slackmark-node";

const POST_TIMEOUT_MS = 10_000;
const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");
// The SDK retries ten times over ~30 minutes by default, which would silently duplicate
// posts and make POST_TIMEOUT_MS per-attempt. Retrying a post is the application's call.
const slack = new WebClient(token, { timeout: POST_TIMEOUT_MS, retryConfig: { retries: 0 } });
const uploader = new FetchSlackUploader({ token });
const converter = createNodeConverter({
  capabilities: "latest",
  rendering: { concurrency: 2 },
  upload: { concurrency: 2 },
  uploader,
});

export interface PreparedAgentPost {
  readonly channel: string;
  readonly threadTs?: string | undefined;
  readonly blocks: ReadonlyArray<Block>;
  readonly text: string;
  readonly receipts: ReadonlyArray<UploadReceipt>;
}

export class AgentPostError extends Error {
  readonly prepared: PreparedAgentPost;
  readonly ambiguous: boolean;
  readonly providerCode: string | undefined;

  constructor(prepared: PreparedAgentPost, options: { readonly cause: unknown }) {
    super("Slack post failed", { cause: options.cause });
    this.name = "AgentPostError";
    this.prepared = prepared;
    const outcome = readSlackOutcome(options.cause);
    this.ambiguous = outcome.ambiguous;
    this.providerCode = outcome.providerCode;
  }
}

function readSlackOutcome(cause: unknown): {
  readonly ambiguous: boolean;
  readonly providerCode: string | undefined;
} {
  try {
    const data = Reflect.get(cause as object, "data");
    const providerCode =
      typeof data === "object" && data !== null && typeof Reflect.get(data, "error") === "string"
        ? (Reflect.get(data, "error") as string)
        : undefined;
    return { ambiguous: providerCode === undefined, providerCode };
  } catch {
    return { ambiguous: true, providerCode: undefined };
  }
}

export async function postAgentMarkdown(
  markdown: string,
  threadTs?: string,
): Promise<PreparedAgentPost> {
  const result = await converter.convert(markdown, { timeoutMs: 30_000 });
  const prepared: PreparedAgentPost = {
    channel,
    threadTs,
    blocks: result.blocks,
    text: result.text,
    receipts: result.receipts,
  };
  try {
    await slack.apiCall("chat.postMessage", {
      channel: prepared.channel,
      thread_ts: prepared.threadTs,
      blocks: prepared.blocks,
      text: prepared.text,
    });
  } catch (cause) {
    throw new AgentPostError(prepared, { cause });
  }
  return prepared;
}

export function shutdownNodeRendering(): Promise<void> {
  return converter.close({ behavior: "drain", timeoutMs: 5_000 });
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
  if (value !== value.trim()) {
    throw new Error(`${name} must not include surrounding whitespace`);
  }
  return value;
}
