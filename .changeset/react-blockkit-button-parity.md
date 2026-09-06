---
"react-blockkit": patch
---

Match the Block Kit Builder's button chrome exactly (measured 2026-09-05, light and dark): danger buttons drop their 1px border like primary buttons, dark filled buttons use Slack's lighter `#177e56`/`#d3305d` fills, outline labels use the control text tone, hover adds Slack's two-layer shadow instead of recoloring filled buttons, presses keep the fill without the shadow, and keyboard focus draws the link-colored 1px + 5px ring on an 8px radius.
