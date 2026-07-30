---
"slackmark": patch
---

Bound pathological Markdown emphasis resolution by metering actual resolver event operations and
falling back to the original source when the parse-local budget is exhausted.
