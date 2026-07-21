# slackmark

## 0.2.0

### Minor Changes

- [#4](https://github.com/SirajChokshi/slackmark/pull/4) [`d5d478a`](https://github.com/SirajChokshi/slackmark/commit/d5d478af592f014cf626f339f9a41fa4695e8ade) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Add opt-in Kroki, mermaid.ink, CodeCogs, and QuickChart URL renderers, plus a fetch-based Slack external file uploader that waits for image processing.

### Patch Changes

- [#7](https://github.com/SirajChokshi/slackmark/pull/7) [`b8b04d1`](https://github.com/SirajChokshi/slackmark/commit/b8b04d1f27ed941389b0baf4baa6c8a0ee728504) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Internal flattening: `SlackMarkConverter`'s constructor deps no longer accept the unused `adapters` field (it was never read — adapters are wired through `AdapterRegistry` by `createConverter`). No runtime behavior changes.
