---
"slackmark": minor
---

Route configured image renderers through Mermaid, display math, and generic code fences. Renderer execution now receives mandatory `OperationControl`, returned image kind is validated at runtime, byte output without an uploader continues the fallback chain, and machine-readable failure metadata lives under `Degradation.details`.
