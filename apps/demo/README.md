# Blocksmith demo

Static one-page demo for `gfm-to-slack-react`, built with
[Waku](https://waku.gg/).

The `/` route explicitly uses Waku's `render: "static"` mode. The resulting
HTML is emitted to `dist/public`; only the CodeMirror playground hydrates as a
client component.

## Development

```bash
pnpm --filter @gfm-to-slack/demo dev
```

## Static build

```bash
pnpm --filter @gfm-to-slack/demo build
```

The demo build first compiles the workspace renderer, then writes the static
site to `apps/demo/dist/public`.
