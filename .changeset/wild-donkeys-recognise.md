---
"react-blockkit": minor
---

Brand `BlockKitInvariantError` and export `isBlockKitInvariantError()`.

The package ships ESM and CJS builds, each with its own copy of the class, so
`instanceof BlockKitInvariantError` is `false` when an error crosses that boundary.
The class prototype now carries a `Symbol.for("slackmark.error.blockKitInvariant")`
brand, and `isBlockKitInvariantError()` reads it — the same pattern `slackmark` and
`slackmark-node` already use. Prefer the guard to `instanceof`.
