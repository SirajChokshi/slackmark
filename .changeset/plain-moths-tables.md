---
"slackmark": patch
---

Never emit a table cell whose `text` is empty.

A blank cell in a markdown table — or a cell GFM pads into a ragged row — produced
`{"type":"raw_text","text":""}`. Slack's published `data_table` schema declares
`"text": {"type": "string", "minLength": 1}` on both `raw_text` and `raw_number`, so such a
payload should be rejected with `invalid_blocks`, and a rejected message is total failure
rather than degradation. Blank cells are ordinary markdown and there was no workaround.

Blank cells are now padded to a single space, matching how section text already guards
itself, and the substitution is recorded as one degradation per table naming how many cells
were padded. `validateBlocks` also learned to reject empty cell text, so the gap cannot
reopen silently — it previously accepted the invalid shape, and a test pinned it.

The `data_table` caption limit, which was an inline `150`, is now the named
`DATA_TABLE_CAPTION_MAX_CHARS`.
