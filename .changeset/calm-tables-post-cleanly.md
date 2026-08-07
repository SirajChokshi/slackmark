---
"slackmark": patch
---

Keep native table output postable through `chat.postMessage`: omit unused column settings, use object placeholders before configured columns, and preserve numeric content as `raw_text` where legacy table blocks reject `raw_number`. Numeric `data_table` cells remain `raw_number`, and table numeric substitutions are reported as structured degradations.
