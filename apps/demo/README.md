# Block Kit demo

Static demo for the standalone `react-blockkit` renderer and the `slackmark`
compiler, built with
[Waku](https://waku.gg/).

The app is one static Waku site with two package homes: `/react-blockkit` and
`/slackmark`. Each home has its own header nav (Playground / Docs) plus
Changelog and GitHub. The package name in the top-left opens a menu to jump
between homes (label + version). `/` and `/markdown` redirect to those homes.

The react-blockkit playground includes eight runtime-validated use-case
templates: release updates, approvals, incident response, metrics, agent
research, team surveys, product catalogs, and changelog announcements.

The slackmark playground converts GFM client-side with `convert()` (debounced)
and renders the result through `react-blockkit`, with a preview/JSON toggle and
listed degradations. It ships five markdown templates (release notes, incident
update, standup notes, RFC proposal, research brief).

## Development

```bash
pnpm --filter @slackmark/demo dev
```

## Static build

```bash
pnpm --filter @slackmark/demo build
```

The demo build first compiles the workspace renderer, then writes the static
site to `apps/demo/dist/public`.

## Visual parity harness

The hidden static `/visual` route renders 21 typed fixture groups in both light
and dark themes. The corpus covers every current layout block and the complete
interactive-element families.

```bash
pnpm --filter @slackmark/demo test:visual
```

Playwright runs pinned system Chrome at DPR 1 and compares each 580px renderer
against Builder goldens with `threshold: 0` and `maxDiffPixels: 0`. Missing
goldens and any differing pixel fail the suite; local snapshots must never be
accepted as Builder goldens.
