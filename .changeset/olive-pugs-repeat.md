---
"slackmark-node": patch
"slackmark": patch
---

Keep structured render failures intact across package entries.

`slackmark-node` bundles each entry without code splitting, so `slackmark-node/renderers`
and `slackmark-node/puppeteer` carried separate copies of `NodeRenderError`. Because a
renderer always observes errors thrown by a runtime from the other entry, the `instanceof`
check in `KatexRenderer` and `MermaidRenderer` never matched: a backpressure rejection
arrived at the caller as a bare `render_failed` with `stage: "render"` and
`retryable: false`, discarding both the real stage and the fact that a retry would help.

`NodeRenderError` now carries a registry-keyed brand and `isNodeRenderError()` is exported
from all three entries. `isOperationError()` and `isConfigurationError()` are likewise now
exported from `slackmark/slack` and `slackmark/renderers`, which throw them but previously
offered no way to identify them.
