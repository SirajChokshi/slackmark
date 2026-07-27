---
"slackmark": patch
---

Fix three defects in task list conversion.

**Inline content is preserved instead of flattened.** `- [x] see [the manual](https://example.com/manual)`
kept only `see the manual`, reporting the URL as a degradation. Both rungs now carry the
link — Slack's `markdown` block renders `[label](url)`, and a `rich_text` section holds a
real `link` element next to the unicode checkbox — and emit no degradation for it. The same
change recovers reference links (`[label][ref]`), which were previously dropped silently,
along with emphasis, strong, strikethrough and inline code. An autolink no longer reports a
"URL dropped" degradation for a URL that was in the output all along.

**A plain bullet in a mixed list is no longer rendered as an unchecked task.** `- plain item`
inside a task list became `- [ ] plain item`, presenting work the author never wrote as
unfinished. Plain items keep a plain bullet, matching the `rich_text` rung.

**Slack entity syntax survives the notification text.** `- [x] task <@U123> x` produced a
`text` fallback of `- [x] task <@U123 x`. Mentions, channel references, broadcasts, user
groups, date tokens and labelled links all lost their closing bracket, and `<#C123|general>`
also lost its `#`. They now read the same as they do everywhere else.

Two losses are still reported, because they are still real:

- An image on the `markdown` rung keeps its URL but renders as link text. This is now
  reported as `image → link` rather than `image → label_only`. The `rich_text` rung hoists
  images into real image blocks instead.
- A table or code fence inside an item has no inline form on either rung, so URLs inside it
  are still flattened away and reported. The `rich_text` rung previously failed to report
  this; both rungs now do.
