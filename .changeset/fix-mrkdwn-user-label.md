---
"react-blockkit": patch
---

Fix mrkdwn user mentions with labels: `<@U123|ada>` now parses the id as `U123` (so resolvers receive a real user id) and shows the label when no resolver matches, mirroring the existing channel and usergroup handling. Previously the whole `U123|ada` blob was treated as the id.
