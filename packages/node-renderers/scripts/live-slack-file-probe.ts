import { WebClient } from "@slack/web-api";
import { FetchSlackUploader } from "slackmark/slack";
import { createNodeConverter } from "slackmark-node";

const token = requiredEnvironment("SLACK_BOT_TOKEN");
const channel = requiredEnvironment("SLACK_CHANNEL_ID");
// No SDK retries: a probe must observe exactly one post attempt.
const slack = new WebClient(token, { retryConfig: { retries: 0 } });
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
    result.receipts[0].processing !== "verified" ||
    result.receipts[0].shared !== false
  ) {
    throw new Error("Probe did not verify exactly one completed private upload");
  }
  const images = result.blocks.filter((block) => block.type === "image");
  const image = images[0];
  const receipt = result.receipts[0];
  const blockFileId =
    image?.type === "image" && image.slack_file !== undefined && "id" in image.slack_file
      ? image.slack_file.id
      : undefined;
  if (images.length !== 1 || blockFileId === undefined || blockFileId !== receipt.fileId) {
    throw new Error("Image block file ID does not match the upload receipt");
  }
  const response = await slack.apiCall("chat.postMessage", {
    channel,
    blocks: result.blocks,
    text: result.text,
  });
  const timestamp = Reflect.get(response, "ts");
  if (response["ok"] !== true || typeof timestamp !== "string") {
    throw new Error("Slack did not confirm exactly one posted message");
  }
  process.stdout.write(`${JSON.stringify({ channel, timestamp })}\n`);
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
