---
"slackmark": patch
---

Stop losing link and image URLs when a block is flattened, and keep the flattened text readable.

Several paths flatten a block into a plain text run, and `mdast-util-to-string` keeps only
labels and alt text. Two things went wrong as a result.

**URLs disappeared.** A link or image inside a GFM task list item lost its URL with an empty
`degradations` array — `- [x] see [the manual](https://example.com/manual)` emitted
`- [x] see the manual` and said nothing. The same happened in footnote bodies, and in four
nested wrapper shapes (a table inside a blockquote, a block child of a list item, a table
inside a list item, a list inside a blockquote) where only a generic flattening degradation
was recorded. Task lists are ubiquitous in PR descriptions and agent-written markdown, so this
was the most likely of the group to be hit. Every discarded URL now emits a `link`/`image`
degradation naming it, extending the accounting that [#90](https://github.com/SirajChokshi/slackmark/pull/90)
introduced for images inside links.

**The surviving text ran together.** Descendants were concatenated with no separator, so a
table in a blockquote became `"ab12"` and a two-paragraph footnote became
`"para onepara two"`. Flattened tables now keep their cell and row separators, lists keep
their bullets, and sibling blocks keep their newlines.

This makes the loss visible and the text readable; it does not yet preserve the URLs
themselves, which is a rendering change rather than a reporting fix.
