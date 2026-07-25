---
"slackmark": patch
---

Fix three defects that only appeared in built or long-form output.

- Error identity now survives entry boundaries. Each published entry bundles its own copy
  of the error classes, so an abort raised inside `slackmark/slack` failed an `instanceof`
  check made from `slackmark` and was silently demoted to a content degradation on the
  `convertWithContext` seam. The classes carry a registry-symbol brand, and `slackmark`
  exports `isOperationError` / `isConfigurationError` and `slackmark/slack` exports
  `isSlackUploadError` for consumers with the same problem. `instanceof` keeps working
  within one entry.
- Single-dollar inline math is off by default. `enableMath` no longer reads `$200/mo
  versus $350/mo` as math, which deleted both dollar signs and restyled the span as code
  in blocks and in the notification text. `$$…$$` is unchanged; set the new
  `enableInlineMath: true` to restore `$x$`.
- The 50-block budget is charged against emitted blocks rather than source nodes. A run of
  60 paragraphs coalesces into one block but previously dropped the last ten.
