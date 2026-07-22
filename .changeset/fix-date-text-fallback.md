---
"slackmark": patch
---

Notification text for rich text `date` elements without a fallback now renders the timestamp deterministically in UTC (mirroring the renderer's token semantics) instead of dumping the raw format string (e.g. `{date_short} at {time}`) into the message preview. Unknown tokens degrade to the ISO date; out-of-range instants fall back to the raw timestamp.
