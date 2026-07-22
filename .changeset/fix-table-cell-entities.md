---
"slackmark": patch
---

Table cells now run through the shared inline pipeline, so raw Slack entity tokens (`<@U…>`, `<#C…>`, `<!here>`, `<!date^…>`), emoji shortcodes, labeled links, and resolver-based `@mentions` inside cells convert to rich text elements instead of landing in `raw_text` as literal source text. Cells that reduce to one unstyled text run keep the compact `raw_text`/`raw_number` shapes, and `data_table` header rows stay `raw_text` per Slack's constraint.
