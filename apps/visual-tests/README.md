# Block Kit visual parity harness

Private Waku app that hosts the hidden static `/visual` route used by the
Playwright parity suite. It renders typed fixture groups in both light and dark
themes against Builder-captured goldens. No site chrome, no Tailwind — only the
minimal CSS environment the goldens expect.

The corpus covers every current layout block and the complete interactive-element
families, one fixture per component family so a parity fix owns its own golden.
Fixtures marked `pendingParity` are reported as expected failures; the string
says why — the renderer has not reached the re-harvested golden yet, or the
Builder cannot preview the payload at all (synthetic workflow triggers, remote
files, malformed shapes, unresolvable mention ids).

A fixture can also declare `popovers`: controls whose open state is compared
too. The capture tools click the Builder selector and the harness selector,
shoot the union of the renderer and the popover on a flat surface (Slack
portals popovers outside the renderer), and the suite compares that shot with
the `<fixture>--open-<id>` golden.

Every golden is a message-surface capture at the 580px column unless the
fixture sets `builderView` (modal-only payloads such as `file_input` are
captured in the Builder's modal view, whose 472px content column the fixture
mirrors with `width: 472`). Fixture images are served from `public/img` and
mapped to their public Slack-hosted originals in `BUILDER_IMAGE_SOURCES`, since
Slack's servers download every image URL before the preview mounts.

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
