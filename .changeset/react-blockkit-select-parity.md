---
"react-blockkit": patch
---

Render selects the way the Block Kit Builder does (measured 2026-09-05, light and dark): single selects paint a 190px pill (full width inside input blocks) with an 8px radius, a 13px value on Slack's 19.5px line, the tertiary-tone placeholder, and a 20px caret slot; multi-selects render Slack's 36px token field with 29px option tokens and remove glyphs inside input blocks and a "N selected" outline button as section accessories, instead of a native listbox. The native `<select>` stays in the tree for semantics, `onAction`, and the link-colored focus ring. Input hints move to the tertiary tone on the body line box, and input labels keep Slack's 30px label row.
