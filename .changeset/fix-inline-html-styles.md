---
"slackmark": patch
---

Fix inline HTML handling: formatting tags (`<b>`, `<i>`, `<em>`, `<strong>`, `<s>`, `<del>`, `<code>`) now style the text they wrap. remark splits `<b>bold</b>` into separate html/text/html nodes, so the styles silently never applied. Unknown tags such as `<kbd>` are stripped cleanly with a degradation instead of leaking fragments like `kbd>` into the output, and self-closing `<br/>` renders as a line break.
