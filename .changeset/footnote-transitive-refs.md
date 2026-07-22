---
"slackmark": patch
---

Footnotes referenced only from other footnote bodies are now rendered (GitHub lists them too); previously their content silently vanished. Nested footnote references inside footnote bodies now keep their `[n]` markers instead of being dropped from the text. Cycles and self-references are handled without loss.
