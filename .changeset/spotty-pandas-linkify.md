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

Two further defects in the same output, both meaning-changing:

**A plain bullet in a mixed list was rendered as an unchecked task.** `checked` has three
states — `true`, `false` and `undefined` — and the serializer collapsed them into two, so
`- plain item` inside a task list became `- [ ] plain item`: unfinished work the author never
wrote. A plain item now keeps a plain bullet, which is what the `rich_text` rung already did,
so the two rungs no longer disagree. An item whose literal text begins with `[x]` is escaped,
since a bare bullet in front of it would otherwise re-create the checkbox.

**Slack entity syntax was mangled in the notification text.** `- [x] task <@U123> x` produced
a `text` fallback of `- [x] task <@U123 x`. The `markdown` block's plain-text projection
stripped `#` and `>` everywhere, and those characters close every Slack entity and open a
channel reference. Every entity form was affected — `<#C123|general>` also lost its `#`, and
`<!here>`, `<!subteam^…>`, `<!date^…>` and labelled links all lost their closing bracket.
Entities are now projected the way the structured `rich_text` path projects the equivalent
element, so a mention reads the same whichever route it took, and `#`/`>` are only treated as
markup at the start of a line. Backslash escapes are also resolved, so the reader sees the
character rather than the escape.

