import { createNodeConverter } from "slackmark-node";

declare const agentMarkdown: string;

const token = process.env["SLACK_BOT_TOKEN"]!;
const channel = "C012345";
const slackmark = createNodeConverter({
  slackToken: token,
  upload: { channelId: channel },
});

try {
  const result = await slackmark.convert(agentMarkdown);
  const response = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      channel,
      blocks: result.blocks,
      text: result.text,
    }),
  });
  if (!response.ok) {
    throw new Error(`chat.postMessage failed with HTTP ${String(response.status)}`);
  }
} finally {
  await slackmark.close();
}
