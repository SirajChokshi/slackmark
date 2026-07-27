---
"react-blockkit": minor
---

Brand `BlockKitInvariantError` and export `isBlockKitInvariantError()`.

The package ships an ESM build and a CJS build, each carrying its own copy of the class,
and a consumer can load both — a server path resolving `dist/index.cjs` while the client
bundle resolves `dist/index.js` is ordinary in a React framework, and duplicate installs
do the same. `instanceof BlockKitInvariantError` is `false` across that boundary, so a
caller checking it silently failed to recognise its own error.

The class prototype now carries a `Symbol.for("slackmark.error.blockKitInvariant")` brand,
shared by every copy, and `isBlockKitInvariantError()` reads it. This is the pattern
`slackmark` and `slackmark-node` already use for their errors; prefer the guard to
`instanceof`. Like the others, the guard rejects a look-alike error that merely carries
the same `name`, does not propagate a hostile brand getter, and never matches a non-object.

`instanceof` keeps working within a single copy, so nothing breaks.
