---
"gfm-to-slack": patch
---

Internal flattening: `GfmToSlackConverter`'s constructor deps no longer accept the unused `adapters` field (it was never read — adapters are wired through `AdapterRegistry` by `createConverter`). No runtime behavior changes.
