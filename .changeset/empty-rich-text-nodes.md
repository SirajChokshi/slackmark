---
"slackmark": patch
---

Omit empty rich_text text runs (including empty styled quote/code) with a degradation, and reject `text: ""` in `validateBlocks` so Slack-bound output cannot carry empty inline text.
