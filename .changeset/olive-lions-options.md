---
"slackmark": patch
---

Validate caller options on the `convertWithContext` seam.

`SlackMarkConverter.convertWithContext()` forces `overflow: "degrade"` before handing options
down, which hid an invalid caller value from `resolveConfig` entirely. An invalid `overflow`
was therefore silently discarded on that one seam, while `convert()`,
`convertToMessages()` and the `createNodeConverter()` factory all correctly threw
`ConfigurationError`. It is the seam `slackmark-node` uses for every conversion, so a typo in
its per-call `overflow` went unnoticed.

Caller options are now validated before the override is applied. No output changes for any
valid input; the standards call for programmer errors to fail fast, and three of four sibling
surfaces already did.
