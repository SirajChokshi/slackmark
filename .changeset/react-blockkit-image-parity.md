---
"react-blockkit": minor
---

Match the Block Kit Builder's image block (measured 2026-09-05, light and dark): a 22px caption row with the title in the context tone, the file size in parentheses when the new `resolvers.imageSize` callback knows the byte count (Slack's `convertFilesize` rounding: "777 B", "5 kB", "1 MB"), and a link-tone caret button that collapses the image (down/right glyph swap, keyboard focus ring); the preview scales into Slack's 600×400 whole-pixel box, clamps to the column while keeping that ratio, and carries the 1px inset hairline; context image elements sit inline on the text baseline with a 4px spacer.
