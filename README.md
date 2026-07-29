# Slackmark

Slackmark turns Markdown into Slack Block Kit JSON. It supports CommonMark and
GFM, plus extensions for Mermaid diagrams, math, admonitions, task lists, and
mentions. It is especially useful for agent and LLM output: models can write
natural Markdown while Slackmark handles Slack’s structure, capabilities, and
limits.

This repo also includes `react-blockkit`, React components that render Slack
Block Kit JSON exactly as Slack does for faithful testing of bot and agent UIs,
message templates, and generative content.

## Packages

| Package | Path | npm name | Purpose |
| --- | --- | --- | --- |
| Slackmark | [`packages/core`](./packages/core) | `slackmark` | Compile Markdown (e.g. LLM outputs) to Slack Block Kit |
| Node image rendering | [`packages/node-renderers`](./packages/node-renderers) | `slackmark-node` | Local Mermaid/KaTeX images ([guide](https://github.com/SirajChokshi/slackmark/blob/main/apps/site/src/docs/slackmark/rasterize-content/overview.mdx)) |
| React Block Kit renderer | [`packages/react-renderer`](./packages/react-renderer) | `react-blockkit` | Render any Block Kit JSON in React |
| Static site | [`apps/site`](./apps/site) | private | Exercise both packages independently and together |
| Visual parity harness | [`apps/visual-tests`](./apps/visual-tests) | private | Playwright suite against Block Kit Builder goldens |

## Scripts

```bash
pnpm install
pnpm verify   # typecheck + oxlint + oxfmt --check + layer/vi-mock checks + test
pnpm build
pnpm smoke    # offline pipeline smoke (requires build first)
pnpm fuzz     # deep seeded fuzz campaign (opt-in; `pnpm verify` runs a bounded slice)
pnpm test:visual  # Block Kit Builder golden parity (local; see apps/visual-tests)
```

## Smoke testing

After `pnpm -r build`, run the Slackmark → Block Kit pipeline against fixture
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

The live run also sends two exploratory probes whose outcomes are reported but
never affect the exit status: a **chart-cap probe** (one message with three
small `data_visualization` pie blocks, checking whether Slack accepts a third
chart per message beyond the library's two-chart budget) and an
**emoji-fallback probe** (a rich text `emoji` element with an unknown name,
confirming Slack renders the literal `:name:` fallback that liberal shortcode
conversion relies on).

See [`packages/core/README.md`](./packages/core/README.md) for conversion;
[`slackmark-node`](./packages/node-renderers) or the
[Rasterize content guide](https://github.com/SirajChokshi/slackmark/blob/main/apps/site/src/docs/slackmark/rasterize-content/overview.mdx)
for local images; and
[`packages/react-renderer/README.md`](./packages/react-renderer/README.md) for
preview rendering. The Waku site is documented in
[`apps/site/README.md`](./apps/site/README.md). Lint rule mapping:
[`docs/linting.md`](./docs/linting.md).

## License

MIT © Siraj Chokshi
