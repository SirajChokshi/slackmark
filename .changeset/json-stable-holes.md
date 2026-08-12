---
"slackmark": patch
---

Reject Mermaid pie/xychart tokens that would JSON-mutate (`-0`, integers outside the safe range) and stop `validateBlocks` from branding Slack-invalid `-0` numbers or empty `container.child_blocks`.
