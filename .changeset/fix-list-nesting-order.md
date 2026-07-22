---
"slackmark": patch
---

Fix nested list ordering: sublists now render directly after their parent item instead of after all sibling items, matching Slack's document-order `rich_text_list` nesting. Ordered lists that continue after a sublist carry an `offset` so numbering resumes correctly. The unicode task-list fallback interleaves the same way.
