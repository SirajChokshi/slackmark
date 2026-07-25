import type { BlockKitData } from "react-blockkit";

/** Rendered on both the message and modal surfaces so the difference is visible. */
export const SURFACE_DEMO: BlockKitData = {
  blocks: [
    { type: "header", text: { type: "plain_text", text: "Deploy summary" } },
    {
      type: "section",
      text: { type: "mrkdwn", text: "*api-gateway* `v2.41.0` is live in `us-east-1`." },
    },
    {
      type: "input",
      label: { type: "plain_text", text: "Rollback note" },
      element: { type: "plain_text_input", action_id: "note" },
    },
    {
      type: "actions",
      elements: [
        {
          type: "button",
          action_id: "confirm",
          style: "primary",
          text: { type: "plain_text", text: "Confirm" },
        },
      ],
    },
  ],
};
