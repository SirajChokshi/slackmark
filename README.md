# gfm-to-slack (monorepo)

pnpm workspace for **gfm-to-slack** — GitHub-Flavored Markdown → Slack Block Kit.

## Packages

| Package | Path | npm name |
| --- | --- | --- |
| Core library | [`packages/core`](./packages/core) | `gfm-to-slack` |
| React renderer | [`packages/react-renderer`](./packages/react-renderer) | `gfm-to-slack-react` |
| Static demo | [`apps/demo`](./apps/demo) | private |

Future siblings (not yet): CLI.

## Scripts

```bash
pnpm install
pnpm verify   # typecheck + oxlint + oxfmt --check + layer/vi-mock checks + test
pnpm build
```

See [`packages/core/README.md`](./packages/core/README.md) for conversion and
[`packages/react-renderer/README.md`](./packages/react-renderer/README.md) for
preview rendering. The Waku demo is documented in
[`apps/demo/README.md`](./apps/demo/README.md). Lint rule mapping:
[`docs/linting.md`](./docs/linting.md).

## License

MIT © Siraj
