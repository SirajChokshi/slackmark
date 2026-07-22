---
"slackmark": patch
---

Truncation no longer splits UTF-16 surrogate pairs. Every clamp/truncation site (section text, image alt/title, chart labels and titles, data_table caption, container title, footnote context, notification text, markdown-block chunking) previously cut on code-unit boundaries and could emit a lone surrogate — malformed UTF-16 that Slack rejects with `invalid_blocks`. Cuts now back off one unit when they would land mid-pair.
