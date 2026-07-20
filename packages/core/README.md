# gfm-to-slack

Convert GitHub-Flavored Markdown into Slack Block Kit JSON — rich_text-first, capability-gated, with structured degradations.

## Features

- GFM → Block Kit (`rich_text`, `header`, `table`, `data_table`, `markdown`, `data_visualization`, `container`, …)
- Capability profiles (`latest`, `conservative`, dated presets)
- Ordered fallback chains with `Degradation` records (never silent)
- Message budgets (50 blocks, table/markdown/chart caps)
- Mermaid `pie` / `xychart-beta` → native charts; other diagrams via injectable renderers
- OOP + constructor DI; `convert()` convenience for simple use

## Quickstart

```ts
import { convert } from "gfm-to-slack";

const { blocks, text, degradations } = await convert("# Hello **Slack**");
```

Advanced (inject fakes / custom adapters):

```ts
import { createConverter } from "gfm-to-slack";

const converter = createConverter({
  capabilities: "2026-03",
  renderers: [myRenderer],
  uploader: myUploader,
});
const result = await converter.convert(markdown);
```

## API

| Export | Role |
| --- | --- |
| `convert` / `convertToMessages` | Convenience functions (default wiring per call) |
| `createConverter` | Composition root |
| `GfmToSlackConverter` | Stateless converter class |
| `NodeAdapter` / `Candidate` | Extension seams |
| `ImageRenderer` / `SlackUploader` | Phase-2 renderer seams |
| `validateBlocks` | Limit validator |

Result shape: `{ blocks, text, degradations }` — total on user markdown (never throws).

## Compat profiles

| Preset | Flags |
| --- | --- |
| `latest` (default) | all |
| `conservative` | `richText` only |
| `2025-02` | + `markdownBlock` |
| `2025-08` | + `tableBlock` |
| `2026-03` | + `preformattedLanguage`, `headerLevel` |
| `2026-05` | + `dataTable` |
| `2026-06` | + `dataVisualization`, `containerBlock` |

Pass a preset name, a flags object, and/or `capabilityOverrides`.

## Adapters / renderers

Built-in adapters cover the mapping matrix. Prepend custom `NodeAdapter`s via `createConverter({ adapters })`.

Image renderers (kroki, mermaid.ink, …) are **not** bundled — implement `ImageRenderer` and optionally `SlackUploader` for bytes. Absent renderer ⇒ preformatted mermaid/source fallback.

## Optional remark plugins

`remark-math` and `remark-frontmatter` are dependencies; enable with `enableMath` / `enableFrontmatter`.

## License

MIT © Siraj
