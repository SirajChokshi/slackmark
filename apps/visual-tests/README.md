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

## Harvesting Builder goldens

The goldens come from the real Block Kit Builder, which needs a Slack session.
The harvest runs against a Chrome you have signed in to, never against a
headless profile with stored credentials:

```bash
# 1. Start Chrome with a dedicated profile and a CDP port, open the Builder,
#    and sign in to a workspace in that window.
google-chrome --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.config/google-chrome-bkb" \
  --force-device-scale-factor=1 --window-size=1800,1150 \
  https://app.slack.com/block-kit-builder/

# 2. Capture every fixture (or a subset by id) from the Builder preview.
pnpm --filter @slackmark/visual-tests capture:builder -- buttons single-selects

# 3. Capture the same fixtures from the running harness and diff them.
pnpm --filter @slackmark/visual-tests capture:harness -- buttons single-selects
pnpm --filter @slackmark/visual-tests compare -- \
  test-results/builder/buttons-light.png test-results/harness/buttons-light.png \
  test-results/buttons-light
```

`promote:golden` copies a Builder capture into `test/visual/goldens` and
records its sha256, capture date, browser, and surface in the manifest; it
refuses harness screenshots and state captures. Captures land in
`captures/` (gitignored) so Playwright's `test-results` cleanup never wipes
them.

`capture:builder` loads each fixture payload through the Builder URL hash,
forces the fixture's theme with the Builder's theme toggle, screenshots
`.p-block_kit_renderer` at DPR 1 (the same capture the existing goldens use;
see `test/visual/goldens/manifest.json`), and writes a `.dom.json` next to each
PNG with the bounding box and computed styles of every element in the preview
subtree. `capture:harness` writes the same dump for the renderer, so a
mismatch is read off the two JSON files rather than guessed from pixels.
`compare` writes a `-diff.png`, a three-up `-sheet.png` (Builder | renderer |
diff), and a JSON summary using the suite's pixel rule. A capture becomes a
golden only when the fixture JSON, theme, and renderer width match, and the
manifest entry is updated with the new sha256.

Both capture tools accept `--state <kind>:<selector>` (`hover`, `focus`,
`active`, `open`; repeatable) to record interaction states, and
`capture:builder` takes `--json <file>` for one-off probe payloads that are not
fixtures yet (`--id`, `--theme`, `--width`, `--surface` refine it). Without
`--state`, both tools also walk the fixture's declared `popovers` — an opening
click (or the `kind` the state names: `hover`, `focus`, `active`), an optional
`followUp` click, optional typed `type` text, and an optional `viewport` for
dialogs sized to it — and write
`<fixture>--open-<id>` captures that `promote` accepts as goldens; each such
run starts from a fresh page, and dialogs are shot with the pointer parked. The
Builder tab is emulated to the harness's `America/Los_Angeles` zone
(`BKB_TIMEZONE`) so viewer-zone labels compare like-for-like, and payloads the
Builder rejects are reported with its validation message instead of a timeout.
`compare` takes `--crop x,y,w,h --scale n` to magnify a region. `diff-dom`
aligns a Builder `.dom.json` with a harness one and prints the geometry and
computed-style differences. See the header comments of the scripts for the
full option list.
