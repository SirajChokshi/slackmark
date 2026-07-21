# slackmark

SlackMark is the Markdown dialect this compiler understands: CommonMark → GFM
→ **SlackMark**. It adds Mermaid charts, math, admonitions, task lists, and
mentions to GFM, then compiles the result to Slack Block Kit JSON. Compilation
is rich_text-first, capability-gated, and reports structured degradations.

Need a React preview? [`react-blockkit`](https://github.com/SirajChokshi/slackmark/tree/main/packages/react-renderer)
renders any Block Kit JSON and pairs perfectly with `slackmark`.

## Features

- SlackMark → Block Kit (`rich_text`, `header`, `table`, `data_table`, `markdown`, `data_visualization`, `container`, …)
- Capability profiles (`latest`, `conservative`, dated presets)
- Ordered fallback chains with `Degradation` records (never silent)
- Message budgets (50 blocks, table/markdown/chart caps)
- Mermaid `pie` / `xychart-beta` → native charts; other diagrams via injectable renderers
- OOP + constructor DI; `convert()` convenience for simple use

## Quickstart

```bash
pnpm add slackmark
```

```ts
import { convert } from "slackmark";

const { blocks, text, degradations } = await convert("# Hello **Slack**");
```

Advanced (inject fakes / custom adapters):

```ts
import { createConverter } from "slackmark";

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
| `SlackMarkConverter` | Stateless converter class |
| `NodeAdapter` / `Candidate` | Extension seams |
| `ImageRenderer` / `SlackUploader` | Renderer and upload seams |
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

## Renderers & uploads

Built-in adapters cover the mapping matrix. Prepend custom `NodeAdapter`s via `createConverter({ adapters })`.

No renderer or uploader is enabled by default, so default conversion performs no network I/O. Hosted renderers only compose durable public PNG URLs; they return `null` when Slack's 3,000-character `image_url` limit would be exceeded. An absent or declining renderer falls back to preformatted source and records a degradation.

Import first-party URL adapters from the dedicated subpath:

```ts
import { createConverter } from "slackmark";
import {
  CodeCogsRenderer,
  KrokiRenderer,
  MermaidInkRenderer,
  QuickChartRenderer,
} from "slackmark/renderers";

const converter = createConverter({
  renderers: [new KrokiRenderer()],
});
```

- `KrokiRenderer` covers Mermaid, PlantUML, GraphViz/Dot, D2, Vega-Lite, and other Kroki diagram types.
- `MermaidInkRenderer` emits pako-state PNG URLs with a non-transparent background by default.
- `CodeCogsRenderer` emits `png.image` URLs for math/LaTeX requests.
- `QuickChartRenderer` emits full Chart.js GET URLs and never uses expiring `/chart/create` short URLs.

Hosted services receive the diagram, formula, or chart configuration encoded in the URL when Slack fetches the image. Treat them as explicit data-egress opt-ins. Each adapter accepts `baseUrl` for a self-hosted deployment:

```ts
const privateRenderers = [
  new KrokiRenderer({ baseUrl: "https://kroki.internal.example" }),
  new MermaidInkRenderer({ baseUrl: "https://mermaid.internal.example" }),
  new QuickChartRenderer({ baseUrl: "https://charts.internal.example" }),
];
```

Bytes-producing renderers need a `SlackUploader`. The fetch implementation uses Slack's external upload flow and waits for `files.info` to report processed image metadata before returning:

```ts
import { createConverter } from "slackmark";
import { FetchSlackUploader } from "slackmark/slack";

const uploader = new FetchSlackUploader({
  token: slackBotToken,
  channelId: targetChannelId,
});

const converter = createConverter({
  renderers: [localBytesRenderer],
  uploader,
});
```

Inject `fetch`, sleep, and clock functions for deterministic tests. The Slack token needs `files:write` and `files:read`; supplying `channelId` shares the upload to the target channel for reliable `slack_file` rendering.

## Optional remark plugins

`remark-math` and `remark-frontmatter` are dependencies; enable with `enableMath` / `enableFrontmatter`.

## License

MIT © Siraj
