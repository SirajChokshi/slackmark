import { WebClient } from "@slack/web-api";
import { FetchSlackUploader } from "slackmark/slack";
import { createNodeConverter } from "slackmark-node";

const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");
const slack = new WebClient(token);
const uploader = new FetchSlackUploader({ token, waitForProcessing: true });
const converter = createNodeConverter({ uploader });

try {
  const result = await converter.convert(
    "```mermaid\nflowchart LR\n  PrivateUpload --> SlackFileBlock\n```",
    { timeoutMs: 30_000 },
  );
  if (result.degradations.length > 0) {
    throw new Error(`Probe degraded: ${JSON.stringify(result.degradations)}`);
  }
  if (
    result.receipts.length !== 1 ||
    result.receipts[0]?.phase !== "completed" ||
    result.receipts[0].processing !== "verified"
  ) {
    throw new Error("Probe did not verify exactly one completed private upload");
  }
  const response = await slack.apiCall("chat.postMessage", {
    channel,
    blocks: result.blocks,
    text: result.text,
  });
  process.stdout.write(`${JSON.stringify(response)}\n`);
} finally {
  await converter.close({ behavior: "drain", timeoutMs: 5_000 });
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
