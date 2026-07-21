# The SlackMark suite

SlackMark is the Markdown dialect this suite understands: CommonMark → GFM →
**SlackMark**. It adds Mermaid charts, math, admonitions, task lists, and
mentions to GFM. The `slackmark` compiler emits Slack Block Kit JSON.

The suite also includes `react-blockkit`: React components that render Slack
Block Kit JSON exactly as Slack does. It accepts any Block Kit payload and
pairs perfectly with `slackmark` when a React preview is useful.

## Packages

| Package | Path | npm name | Purpose |
| --- | --- | --- | --- |
| SlackMark compiler | [`packages/core`](./packages/core) | `slackmark` | Compile SlackMark to Slack Block Kit |
| React Block Kit renderer | [`packages/react-renderer`](./packages/react-renderer) | `react-blockkit` | Render any Block Kit JSON in React |
| Static demo | [`apps/demo`](./apps/demo) | private | Exercise both packages independently and together |

Future siblings (not yet): CLI.

## Scripts

```bash
pnpm install
pnpm verify   # typecheck + oxlint + oxfmt --check + layer/vi-mock checks + test
pnpm build
pnpm smoke    # offline pipeline smoke (requires build first)
```

## Smoke testing

After `pnpm -r build`, run the SlackMark → Block Kit pipeline against fixture
documents (kitchen sink, multi-message split, hostile input):

```bash
pnpm smoke
```

This mode calls `convert()`, `convertToMessages()` (with `overflow: "split"`),
and `validateBlocks()` on every message. It exits non-zero if conversion throws
or validation fails. No network access.

Live Slack smoke (posts fixtures to a workspace):

```bash
export SLACK_BOT_TOKEN='xoxb-…'   # needs chat:write
export SLACK_CHANNEL_ID='C…'
pnpm smoke --post
```

Posts are paced at about one message per second. Any failed fixture post
(`not_authed`, `channel_not_found`, `invalid_blocks`, …) fails the run with a
non-zero exit, so CI and scripts can trust the process status. Use
`pnpm smoke --post --dry-run` to exercise the post code path without calling
`chat.postMessage` (no token required).

The live run also sends a **chart-cap probe**: one message containing three
small `data_visualization` pie blocks. The library enforces a two-chart budget
per message; this probe checks whether Slack’s API accepts or rejects a third
chart in a single `chat.postMessage` payload. The probe is exploratory — its
outcome is reported but never affects the exit status.

See [`packages/core/README.md`](./packages/core/README.md) for conversion and
[`packages/react-renderer/README.md`](./packages/react-renderer/README.md) for
preview rendering. The Waku demo is documented in
[`apps/demo/README.md`](./apps/demo/README.md). Lint rule mapping:
[`docs/linting.md`](./docs/linting.md).

## License

MIT © Siraj
