---
"slackmark": minor
---

Emoji shortcodes now convert liberally: every well-formed `:name:` token becomes a rich text `emoji` element instead of only a 36-name curated subset. This covers Slack's full standard set and custom workspace emoji (`:party-parrot:`); Slack renders a literal `:name:` fallback for names a workspace doesn't know. Word-boundary guards prevent misparsing times and ratios (`12:30:45` stays text). Previously, shortcodes outside the curated set rendered as literal colons in Slack.
