---
"slackmark": patch
---

Fix nested list ordering: nested sublists now emit directly after their parent item (Slack's flat indent model) instead of after all of the parent list's items, and ordered lists resume numbering with the correct `offset` after a nested list. Applies to both the list adapter and the task-list unicode fallback.
