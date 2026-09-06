---
"react-blockkit": minor
---

Match the Block Kit Builder's video block (measured 2026-09-05, light and dark): a provider/author byline (16px icon, black-weight provider name, `|` separator), the description, the title as a link when `title_url` is set, a collapse caret, and Slack's fixed 360×283 poster box that letterboxes the thumbnail on black with a "Video" play pill and hover shade. The play control now links to `video_url` (the title links to `title_url`) instead of one card-wide link, so a video block renders two anchors. `PlayIcon` is redrawn to Slack's 13×14px rounded triangle.
