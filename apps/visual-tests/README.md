# Block Kit visual parity harness

Private Waku app that hosts the hidden static `/visual` route used by the
Playwright parity suite. It renders typed fixture groups in both light and dark
themes against Builder-captured goldens. No site chrome, no Tailwind — only the
minimal CSS environment the goldens expect.

The corpus covers every current layout block and the complete interactive-element
families. Fixtures marked `pendingParity` are skipped until a Builder golden
exists for them.

## Development

```bash
pnpm --filter @slackmark/visual-tests dev
```

## Visual parity suite

```bash
pnpm --filter @slackmark/visual-tests test:visual
```

Playwright runs pinned system Chrome at DPR 1 and compares each fixture's
renderer root against Builder goldens with `threshold: 0.2` and
`maxDiffPixels: 0` (unless a fixture opts into a ratio). Missing goldens and any
differing pixel fail the suite; local snapshots must never be accepted as
Builder goldens — see `.cursor/skills/block-kit-style-harvest/SKILL.md`.
