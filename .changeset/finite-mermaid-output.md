---
"slackmark": patch
---

Reject non-finite Mermaid numeric tokens before chart emission so outbound JSON remains finite. Oversized numbers fall back to source instead of serializing as `null`, and unsafe integer x-axis ranges are rejected before category generation.
