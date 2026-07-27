---
"slackmark": patch
---

Keep links inside task list items instead of flattening them to bare labels.

`- [x] see [the manual](https://example.com/manual)` previously converted to
`- [x] see the manual`, and the URL reached the caller only as a degradation. Neither
destination required that. Slack's `markdown` block renders standard `[label](url)`
syntax, and a `rich_text` section carries real `link` elements alongside the unicode
checkbox — a plain bullet in the same document already proved the second path.

Both rungs now preserve the link and emit no degradation for it. The same serialization
also recovers content that was being discarded silently:

- **Reference links** (`[label][ref]`) were dropped with no degradation at all, because
  the URL accounting only inspected `link` and `image` nodes, never `linkReference`.
  They now resolve through the definition map.
- **Emphasis, strong, strikethrough and inline code** were flattened to bare text even
  though the `markdown` block renders all of them.
- **Autolinks** emitted a "URL dropped" degradation even though the bare URL was sitting
  in the output text. That false report is gone.

What is still disclosed, because it is still true:

- Images on the `markdown` rung keep their URL but render as link text rather than an
  image, which Slack's documentation states explicitly. That is now reported as
  `image → link` rather than `image → label_only`. The `rich_text` rung hoists them into
  real image blocks instead.
- A block child of an item — a table or code fence — has no inline form on either rung and
  is still flattened to text, so URLs inside it are still reported as dropped. This was
  previously unreported on the `rich_text` rung; both rungs now account for it.
