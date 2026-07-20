import type { BlockKitData } from "gfm-to-slack-react";

const DEFAULT_PAYLOAD: BlockKitData = {
  blocks: [
    {
      type: "header",
      level: 2,
      text: {
        type: "plain_text",
        text: "Launch status",
      },
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: "*Website refresh* is ready to ship.\nThe final review passed with no blockers.",
      },
    },
    {
      type: "context",
      elements: [
        {
          type: "plain_text",
          text: "Updated 3 minutes ago · Release #128",
        },
      ],
    },
    {
      type: "divider",
    },
    {
      type: "section",
      fields: [
        {
          type: "mrkdwn",
          text: "*Environment*\nProduction",
        },
        {
          type: "mrkdwn",
          text: "*Owner*\nDesign Systems",
        },
        {
          type: "mrkdwn",
          text: "*Checks*\n24 passed",
        },
        {
          type: "mrkdwn",
          text: "*Risk*\nLow",
        },
      ],
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: "view_release",
          style: "primary",
          text: {
            type: "plain_text",
            text: "View release",
          },
        },
        {
          type: "button",
          action_id: "open_changelog",
          text: {
            type: "plain_text",
            text: "Changelog",
          },
        },
      ],
    },
  ],
};

export const DEFAULT_JSON: string = JSON.stringify(DEFAULT_PAYLOAD, null, 2);
