# slackmark-node

Render Mermaid diagrams and display math to PNG bytes in Node.js, upload them through
Slack's external-file flow, and return native `slack_file` image blocks.

## Install

```bash
pnpm add slackmark slackmark-node
```

Requires Node.js 22.12 or newer. Puppeteer downloads a compatible Chrome for Testing
during installation. This package does not run in browsers, Workers, edge isolates, or
Bun.

## Render and post agent Markdown

```ts
import { WebClient } from "@slack/web-api";
import { createNodeConverter } from "slackmark-node";

const client = new WebClient(process.env.SLACK_BOT_TOKEN);
const slackmark = createNodeConverter({
  slackToken: process.env.SLACK_BOT_TOKEN!,
  upload: { channelId: "C012345" },
});

try {
  const result = await slackmark.convert(agentMarkdown);

  await client.chat.postMessage({
    channel: "C012345",
    blocks: result.blocks,
    text: result.text,
  });
} finally {
  await slackmark.close();
}
```

Create one converter for a long-lived process and reuse it. Browser startup is lazy;
Mermaid and KaTeX share one Chromium instance. `close()` is idempotent and also
available through async disposal.

The Slack token needs `files:write` and `files:read`. Supplying `channelId` shares each
completed upload to that channel before conversion returns.

## Low-level composition

```ts
import { createConverter } from "slackmark";
import { FetchSlackUploader } from "slackmark/slack";
import {
  KatexRenderer,
  LocalKatexAssetLoader,
  MermaidCliRenderer,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
} from "slackmark-node";

const runtime = new PuppeteerRenderRuntime({
  launcher: new PuppeteerBrowserLauncher(),
  concurrency: 2,
  maxQueueSize: 32,
  timeoutMs: 10_000,
});

const converter = createConverter({
  enableMath: true,
  renderers: [
    new MermaidCliRenderer({ runtime }),
    new KatexRenderer({
      runtime,
      assets: new LocalKatexAssetLoader(),
    }),
  ],
  uploader: new FetchSlackUploader({ token: slackBotToken }),
});

try {
  const result = await converter.convert(markdown);
} finally {
  await runtime.close();
}
```

`BrowserLauncher`, `RenderRuntime`, and `KatexAssetLoader` are injectable boundaries for
custom browser provisioning and tests.

## Safety and limits

Inputs are treated as untrusted:

- Mermaid uses strict security, deterministic IDs, and bounded source size.
- KaTeX uses `trust: false`, bounded macro expansion, and bounded dimensions.
- KaTeX CSS and fonts load from the installed package, not a CDN.
- Browser network access is denied by default.
- Every render gets an isolated browser context.
- Concurrency, queue depth, timeout, source, image dimensions, and output bytes are
  bounded.

Set `render.networkPolicy` to `"allow"` only for trusted Mermaid that must load external
assets. Deployment-level egress controls are still recommended.

Renderer, browser, and upload errors become structured, node-scoped `degradations` in
the conversion result. The original Mermaid or TeX source falls back to a preformatted
block; other Markdown continues converting.

## Serverless

Warm instances may cache one converter in module scope. If the platform does not retain
instances, create and close it inside each invocation and expect Chromium cold-start
cost. Platforms with bundle limits can use the low-level `BrowserLauncher` seam with a
compatible `puppeteer-core` and serverless Chromium setup.

## First publish

An npm owner may need to publish `slackmark-node@0.1.0` manually once before npm allows
the repository's OIDC trusted publisher to be configured. Future releases use the
monorepo's Changesets release workflow.

## License

MIT © Siraj. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
