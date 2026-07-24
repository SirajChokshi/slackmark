import { WebClient } from "@slack/web-api";
import { FetchSlackUploader } from "slackmark/slack";
import { createNodeConverter } from "slackmark-node";

const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");
const slack = new WebClient(token);
const uploader = new FetchSlackUploader({ token });
const converter = createNodeConverter();

try {
  const result = await converter.convert(
    "```mermaid\nflowchart LR\n  PrivateUpload --> SlackFileBlock\n```",
    { uploader },
  );
  if (result.degradations.length > 0) {
    throw new Error(`Probe degraded: ${JSON.stringify(result.degradations)}`);
  }
  const response = await slack.apiCall("chat.postMessage", {
    channel,
    blocks: result.blocks,
    text: result.text,
  });
  process.stdout.write(`${JSON.stringify(response)}\n`);
} finally {
  await converter.close();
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
