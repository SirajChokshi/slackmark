---
"slackmark": patch
---

Duplicate link reference and footnote definitions now follow CommonMark first-wins semantics instead of last-wins. Previously `[r]: url1` followed by `[r]: url2` resolved references to `url2` (GitHub renders `url1`), and a duplicated footnote identifier silently replaced the first body with the last one. Ignored duplicates now emit a degradation.
