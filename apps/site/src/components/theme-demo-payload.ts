import type { BlockKitData } from "react-blockkit";

/** Rendered twice on the theming page so light and dark can be compared directly. */
export const THEME_DEMO: BlockKitData = {
  blocks: [
    { type: "header", text: { type: "plain_text", text: "Nightly build" } },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: "*Branch:*\nmain" },
        { type: "mrkdwn", text: "*Tests:*\n214 passed" },
      ],
    },
    { type: "divider" },
    {
      type: "data_visualization",
      title: "Suite duration by shard",
      chart: {
        type: "bar",
        axis_config: { categories: ["1", "2", "3"], y_label: "seconds" },
        series: [
          {
            name: "Duration",
            data: [
              { label: "1", value: 62 },
              { label: "2", value: 48 },
              { label: "3", value: 71 },
            ],
          },
        ],
      },
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: "promote",
          style: "primary",
          text: { type: "plain_text", text: "Promote" },
        },
        {
          type: "button",
          action_id: "revert",
          style: "danger",
          text: { type: "plain_text", text: "Revert" },
        },
        { type: "button", action_id: "logs", text: { type: "plain_text", text: "View logs" } },
      ],
    },
    {
      type: "context",
      elements: [{ type: "mrkdwn", text: "Triggered from `main` · 3 checks passed" }],
    },
  ],
};
