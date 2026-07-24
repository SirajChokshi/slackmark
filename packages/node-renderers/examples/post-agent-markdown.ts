import { WebClient } from "@slack/web-api";
import { createNodeConverter } from "slackmark-node";

declare const agentMarkdown: string;

const token = process.env["SLACK_BOT_TOKEN"]!;
const channel = "C012345";
const slack = new WebClient(token);
const slackmark = createNodeConverter({
  slackToken: token,
  channelId: channel,
});

try {
  const { blocks, text } = await slackmark.convert(agentMarkdown);
  await slack.chat.postMessage({
    channel,
    blocks: [...blocks],
    text,
  });
} finally {
  await slackmark.close();
}
