---
"slackmark": patch
---

Keep outbound Block Kit JSON finite and postable across Mermaid charts. Oversized Mermaid numbers now fall back to source instead of serializing as `null`, and non-progressing x-axis ranges are rejected.
