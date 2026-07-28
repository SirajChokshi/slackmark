---
"slackmark": patch
---

Keep extended grapheme clusters intact when truncating Slack fields or chunking
markdown. Limits remain measured in UTF-16 code units, and markdown chunks still
rejoin to the exact source text.
