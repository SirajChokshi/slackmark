# slackmark-node

Render Mermaid diagrams and display math to local PNGs, then upload them for native
Slack `slack_file` image blocks. This package requires Node.js 22.12 or newer.

## Install

```bash
pnpm add slackmark slackmark-node
```

Puppeteer downloads a compatible Chrome for Testing during installation.

## Convert agent Markdown

```ts
import { FetchSlackUploader } from "slackmark/slack";
import {
  createNodeConverter,
  type OperationControl,
} from "slackmark-node";

const operation = (timeoutMs: number): OperationControl => ({
  signal: undefined,
  deadlineMs: Date.now() + timeoutMs,
});

const converter = createNodeConverter();
const uploader = new FetchSlackUploader({ token: slackBotToken });

try {
  const result = await converter.convert(agentMarkdown, {
    control: operation(30_000),
    uploader,
  });
  await postToSlack(result.blocks, result.text);
} finally {
  await converter.close(operation(5_000));
}
```

The high-level converter owns exactly two renderers in order: Mermaid, then KaTeX.
Provide Slack credentials only through the per-conversion uploader. Create one converter
per long-lived process, reuse it concurrently, and call `close(control)` during shutdown.
Call `warmup(control)` to launch Chromium and load both renderer asset sets through the
same bounded render queue.

`OperationControl.deadlineMs` is an absolute Unix timestamp. Caller abort, deadline, and
shutdown failures are distinct typed exceptions. Content/render/upload failures remain
node-scoped degradations with the original source falling back to preformatted text.

## Advanced composition

Custom renderers use core's explicit composition API and Node subpaths:

```ts
import { createConverter } from "slackmark";
import { KatexRenderer, MermaidRenderer } from "slackmark-node/renderers";
import {
  LocalKatexAssetLoader,
  LocalMermaidAssetLoader,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
} from "slackmark-node/puppeteer";

const runtime = new PuppeteerRenderRuntime({
  launcher: new PuppeteerBrowserLauncher(),
});
const converter = createConverter({
  enableMath: true,
  renderers: [
    new MermaidRenderer({
      runtime,
      assets: new LocalMermaidAssetLoader(),
    }),
    new KatexRenderer({
      runtime,
      assets: new LocalKatexAssetLoader(),
    }),
    customRenderer,
  ],
});
```

Pass the same `OperationControl` to core conversion and `runtime.close(control)`.

## Security and operations

- Mermaid runs with strict security and deterministic IDs.
- KaTeX runs with `trust: false` and bounded macro expansion.
- Each render gets an isolated browser context with browser egress denied.
- Source size, edges, dimensions, PNG structure, output bytes, concurrency, and queue
  depth are bounded.
- `files:write` is required for Slack upload. Optional `files.info` polling also requires
  `files:read`.

Missing Chromium or renderer assets surface from `warmup(control)` or become structured
rendering degradations during conversion. A full queue degrades the affected node and is
retryable. Cleanup failures reject `close()` as `NodeRenderError` with
`code: "cleanup_failed"`; do not treat them as caller aborts or deadlines.

## License

MIT © Siraj. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
