---
"react-blockkit": patch
---

Render rich text references the way Slack does: canvases, list records, messages, workflows, files and work objects become inline entity slugs (grey for bare ids, link-blue with a hover state when they carry a URL, tagged with `data-reference`), tags become 24px rounded chips, canvas user mentions use the grey member chip, attachment mentions are bare links, and citations are 12px pills carrying the bold index, separator, source glyph and display name (memory citations in their button box) — all measured in the Block Kit Builder.
