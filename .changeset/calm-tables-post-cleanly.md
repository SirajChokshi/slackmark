---
"slackmark": patch
---

Keep native table output safe to post: omit unused column settings, use object placeholders before configured columns, and conservatively preserve legacy-table numeric content as `raw_text`. Data tables retain finite, JSON-roundtrippable `raw_number` values and fall back to exact lexical `raw_text` with structured degradations for non-finite or unsafe numbers.
