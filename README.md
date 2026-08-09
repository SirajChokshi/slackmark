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
and `validateBlocks()` on every message. It exits non-zero if conversion throws
or validation fails. No network access.

Public Slack schema canary (no token):

```bash
pnpm smoke --validate-live
```

It sends a small compatibility sample, including Slack's historical numeric
table shape, to the unauthenticated `blocks.validate` endpoint. The
scheduled/manual `Slack output canary` workflow runs the same check against a
packed artifact. This is a best-effort compatibility monitor, not a complete
schema proof or a release gate.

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
