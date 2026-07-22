---
"slackmark": patch
---

Normalize ragged GFM table rows to the header column count before emitting Slack table blocks: shorter rows gain empty cells and excess cells are dropped (with a degradation), matching the GFM spec. Previously ragged rows reached the `table` block misaligned against `column_settings`.
