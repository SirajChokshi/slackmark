# Block Kit demo

Static one-page demo for `gfm-to-slack-react`, built with
[Waku](https://waku.gg/).

The `/` route explicitly uses Waku's `render: "static"` mode. The resulting
HTML is emitted to `dist/public`; only the CodeMirror playground hydrates as a
client component.

The playground includes seven runtime-validated use-case templates: release
updates, approvals, incident response, metrics, agent research, team surveys,
and product catalogs.

The `/markdown` route demonstrates the full pipeline: markdown typed on the
left is converted client-side with `gfm-to-slack`'s `convert()` (debounced),
and the resulting blocks render on the right — as the Block Kit preview by
default, with a toggle to the pretty-printed JSON. Conversion fallbacks
(degradations) are listed beneath the preview when present.

## Development

```bash
pnpm --filter @gfm-to-slack/demo dev
```

## Static build

```bash
pnpm --filter @gfm-to-slack/demo build
```

The demo build first compiles the workspace renderer, then writes the static
site to `apps/demo/dist/public`.

## Visual parity harness

The hidden static `/visual` route renders 21 typed fixture groups in both light
and dark themes. The corpus covers every current layout block and the complete
interactive-element families.

```bash
pnpm --filter @gfm-to-slack/demo test:visual
```

Playwright runs pinned system Chrome at DPR 1 and compares each 580px renderer
against Builder goldens with `threshold: 0` and `maxDiffPixels: 0`. Missing
goldens and any differing pixel fail the suite; local snapshots must never be
accepted as Builder goldens.
