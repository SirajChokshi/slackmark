---
"slackmark": patch
---

Reject malformed and future Block Kit shapes deterministically, and keep link,
date, context-image, and renderer URL emission aligned with `validateBlocks` so
invalid destinations cannot reach Slack.
