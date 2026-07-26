---
"slackmark": patch
---

Flag images dropped from inside a link.

A Slack rich text link element carries plain text, not child elements, so an image nested
in a link — `[![badge](badge.png)](href)`, the README badge idiom — cannot be represented
and is not hoisted either. Only the alt text survived, and nothing said so: the URL
disappeared from both `blocks` and `text` with an empty `degradations` array.

The omission is now recorded as an `image → text` degradation naming the lost URL. A new
fuzz invariant asserts that an image URL either reaches the output or is accounted for by
a degradation, in every position an image can appear.
