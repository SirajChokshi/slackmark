---
"slackmark": patch
---

Resolve link and image references case-insensitively when flattening phrasing to markdown, matching rich-text emission. Empty-label invalid markdown links now degrade to the URL the same way empty HTML anchors already did.
