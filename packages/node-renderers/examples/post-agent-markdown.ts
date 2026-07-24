import { WebClient } from "@slack/web-api";
import { FetchSlackUploader } from "slackmark/slack";
import { createNodeConverter } from "slackmark-node";

const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");
const slack = new WebClient(token);
const uploader = new FetchSlackUploader({ token });
const converter = createNodeConverter({
  capabilities: "latest",
  rendering: { concurrency: 2 },
  upload: { concurrency: 2 },
  uploader,
});

export async function postAgentMarkdown(markdown: string): Promise<void> {
  const result = await converter.convert(markdown, { timeoutMs: 30_000 });
  if (result.degradations.length > 0) {
    process.stderr.write(`${JSON.stringify(result.degradations)}\n`);
  }
  await slack.apiCall("chat.postMessage", {
    channel,
    blocks: result.blocks,
    text: result.text,
  });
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
