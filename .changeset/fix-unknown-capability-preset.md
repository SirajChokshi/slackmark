---
"slackmark": patch
---

Unknown capability preset names now throw `ConfigurationError` instead of silently resolving to `latest`. A typo like `capabilities: "consrvative"` previously enabled every capability — the most permissive preset — with no signal; invalid `overflow` and `strategy` values already failed fast, so preset names now follow the same contract. The error lists the valid preset names.
