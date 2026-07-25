import type { BlockKitData } from "react-blockkit";

/** Rendered with and without resolvers so the fallback chain is visible side by side. */
export const MENTION_DEMO: BlockKitData = {
  blocks: [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: "<@U024BE7LH> merged the release branch into <#C024BE91L> :tada:\ncc <!subteam^S0614TZR7>. Freeze starts <!date^1784764800^{date_short}|Jul 23, 2026>.",
      },
    },
  ],
};
