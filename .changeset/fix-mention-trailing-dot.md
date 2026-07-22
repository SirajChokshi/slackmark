---
"slackmark": patch
---

`@handle` mention detection no longer swallows sentence punctuation: a trailing dot ("ping @sarah.") is left outside the handle so the resolver receives `sarah` and the mention resolves; handles still allow interior dots (`@john.doe`), and dot-led tokens (`@.hidden`) stay literal text.
