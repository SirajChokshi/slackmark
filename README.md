# Slackmark

Slackmark turns Markdown into Slack Block Kit JSON. It supports CommonMark and
GFM, including task lists and tables, plus footnotes, Mermaid diagrams, math,
GitHub-style admonitions, and Slack entity tokens. It is especially useful for
agent and LLM output: models can write natural Markdown while Slackmark handles
Slack’s structure, capabilities, and limits.

This repo also includes `react-blockkit`: React components for previewing Slack
Block Kit JSON in light and dark themes.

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
and `validateBlocks()` on every message, plus representative table, data-table,
chart, markdown-block, and fallback canaries. It exits non-zero if conversion
throws, JSON contains a non-finite number, or validation fails. No network access.

Public Slack schema canary (no token):

```bash
pnpm smoke --validate-live
```

It calls unauthenticated `blocks.validate` sequentially, honors bounded
`Retry-After`/rate-limit backoff, prints exact public validation errors, and
fails non-zero on rejection.

Optional authenticated canary:

```bash
export SLACK_CANARY_BOT_TOKEN='xoxb-…'   # dedicated app; chat:write + channels:history
export SLACK_CANARY_CHANNEL_ID='C…'       # dedicated scratch channel
pnpm smoke --post
```

The authenticated run publicly validates each synthetic case first, posts at
most once per second, suppresses unfurls, and deletes each successful post.
Any post or cleanup rejection fails non-zero. Tokens, channel IDs, and full
authenticated responses are never logged. A lost post response is not retried;
the canary uses bounded channel history to find and delete its run marker. Use
`pnpm smoke --post --dry-run` to exercise preparation without credentials or
network.

The scheduled/manual `Slack output canary` workflow runs the public check
outside ordinary PR and release gates. Its protected `authenticated` input uses
the `slack-canary` environment and the two secrets above. Public evidence logs
the artifact, commit, payload hash, observation time, endpoint, and exact
response. Repository maintainers own failed runs; with Tuesday/Friday cadence,
GitHub Actions failure notifications are the alert route, and more than four
days without a success is a monitoring failure.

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
