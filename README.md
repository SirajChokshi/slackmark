# gfm-to-slack (monorepo)

pnpm workspace for **gfm-to-slack** — GitHub-Flavored Markdown → Slack Block Kit.

## Packages

| Package | Path | npm name |
| --- | --- | --- |
| Core library | [`packages/core`](./packages/core) | `gfm-to-slack` |

Future siblings (not yet): renderer adapters, CLI.

## Scripts

```bash
pnpm install
pnpm verify   # typecheck + oxlint + oxfmt --check + layer/vi-mock checks + test
pnpm build
```

See [`packages/core/README.md`](./packages/core/README.md) for the library API. Lint rule mapping: [`docs/linting.md`](./docs/linting.md).

## License

MIT © Siraj
