---
"react-blockkit": patch
---

Never throw when a block field holds a non-string value.

`react-blockkit` renders untrusted Block Kit JSON, so any leaf can be the wrong type. Three
fields passed their value straight to React as a child, and an object there throws
`Objects are not valid as a React child`, which takes down the host app's whole tree rather
than degrading one block: `file.external_id`, `raw_text`/`raw_number` cell `text` in both
`table` and `data_table`, and `icon_button.icon` in `context_actions`. Each now falls back to
the visible labelled fallback instead.

Two related fields stringified into DOM attributes as `[object Object]` and are now guarded
the same way: a non-string `block_id`, and `timepicker.initial_time` / `file_input.filetypes`.

A new `total-rendering` suite enumerates every leaf of every seeded block and element payload,
replaces it with an object, and asserts no throw and no `[object Object]`, so the next field
added is covered without anyone remembering to.
