---
"slackmark-node": patch
---

Fix the custom-renderer example in the README: the illustrative rendering service now
declares `signal?: AbortSignal | undefined`, so the snippet compiles under
`exactOptionalPropertyTypes` like the rest of the repo. `OperationContext.signal` is
`AbortSignal | undefined`, which the previous `signal?: AbortSignal` parameter rejected.
