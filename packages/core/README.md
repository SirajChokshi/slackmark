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
- Mermaid `pie` / `xychart-beta` → native charts; other mermaid diagrams → configured `renderers` or preformatted fallback
- Display math and non-mermaid code fences → configured `renderers` or preformatted/code text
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
| `conservative` | all flags off |
| `2025-02` | + `markdownBlock` |
| `2025-08` | + `tableBlock` |
| `2026-03` | + `preformattedLanguage`, `headerLevel` |
| `2026-05` | + `dataTable` |
| `2026-06` | + `dataVisualization`, `containerBlock` |

Pass a preset name, a flags object, and/or `capabilityOverrides`.

## Renderers & uploads

Built-in adapters cover the mapping matrix. Prepend custom `NodeAdapter`s via `createConverter({ adapters })`.

No renderer or uploader is enabled by default, so default conversion performs no network I/O. Mermaid fences consult `config.renderers` after native `pie` / `xychart-beta` candidates. Display math and generic code fences consult the same ordered renderer list before their preformatted fallback. Each renderer's `canRender` method decides which normalized languages it accepts.

Hosted URL renderers compose durable public PNG URLs (no network I/O in core); they return `null` when Slack's 3,000-character `image_url` limit would be exceeded. Renderer, uploader, and capability-check failures remain scoped to one Markdown node and emit structured degradations before fallback.

Import first-party URL adapters from the dedicated subpath:

```ts
import { createConverter } from "slackmark";
import { KrokiRenderer, MermaidInkRenderer } from "slackmark/renderers";

const converter = createConverter({
  renderers: [new MermaidInkRenderer()],
  // or: renderers: [new KrokiRenderer()],
});
```

- `MermaidInkRenderer` emits pako-state PNG URLs for mermaid fences with a non-transparent background by default.
- `KrokiRenderer` handles Mermaid and supported diagram fence languages such as `d2`, `dot`, and `plantuml`.
- `CodeCogsRenderer` handles display math and `katex`, `latex`, `math`, or `tex` fences.
- `QuickChartRenderer` handles `chart`, `chart.js`, `chartjs`, and `quickchart` fences.

Hosted services receive the diagram source encoded in the URL when Slack fetches the image. Treat them as explicit data-egress opt-ins. Each adapter accepts `baseUrl` for a self-hosted deployment:

```ts
const privateRenderers = [
  new KrokiRenderer({ baseUrl: "https://kroki.internal.example" }),
  new MermaidInkRenderer({ baseUrl: "https://mermaid.internal.example" }),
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

## Raw Slack entities

Markdown that already contains Slack mrkdwn tokens — `<@U…>`, `<#C…>`, `<!here>`,
`<!subteam^S…>`, `<!date^…>` — converts to native rich text elements (no resolvers
required). HTML-entity-escaped forms such as `&lt;@U123&gt;` convert the same way:
remark decodes character references before slackmark sees the text. To keep the
syntax literal, wrap it in a code span (`` `<@U123>` ``).

## Optional remark plugins

`remark-math` and `remark-frontmatter` are dependencies; enable with `enableMath` / `enableFrontmatter`. Display math is parsed when enabled, then offered to configured renderers before preformatted fallback. Inline math remains code-styled text.

## License

MIT © Siraj
