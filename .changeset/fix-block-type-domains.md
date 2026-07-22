---
"slackmark": patch
"react-blockkit": patch
---

Align the shared Block Kit type surface so `slackmark` converter output satisfies `react-blockkit`'s typed input in strict positions (`satisfies BlockKitData`, `readonly RenderableBlock[]`), matching the documented pairing.

- `slackmark` narrows fields to the domains Slack accepts and the converter emits: rich text `border` is `0 | 1` (was `number`), `header.level` is `1 | 2 | 3 | 4` (was `number`; `validateBlocks` already rejected other values), `image` requires exactly one of `image_url` or `slack_file` (both were optional), and `container.child_blocks` excludes blocks Slack rejects as children (`markdown`, `data_table`, `data_visualization`, nested `container`).
- `react-blockkit` accepts explicit `undefined` on optional properties of its hand-written block data interfaces, so `exactOptionalPropertyTypes` consumers (including `slackmark` output typed as `?: T | undefined`) assign cleanly — consistent with its `DeepReadonly`-derived types, which already did.
