# slackmark-node

Render Mermaid diagrams and display math to local PNGs, upload them, and emit native
Slack `slack_file` image blocks. Requires Node.js 22.12 or newer.

## Install

```bash
pnpm add slackmark slackmark-node
```

## Convert

```ts
// snippet: compile
import { FetchSlackUploader } from "slackmark/slack";
import { createNodeConverter } from "slackmark-node";

declare const slackBotToken: string;
declare const agentMarkdown: string;
declare function postToSlack(blocks: unknown, text: string): Promise<void>;
declare function securelyStoreOperationalReceipts(receipts: unknown): void;

const converter = createNodeConverter({
  uploader: new FetchSlackUploader({ token: slackBotToken }),
});

try {
  const result = await converter.convert(agentMarkdown, { timeoutMs: 30_000 });
  await postToSlack(result.blocks, result.text);
  securelyStoreOperationalReceipts(result.receipts);
} finally {
  await converter.close({ behavior: "drain", timeoutMs: 5_000 });
}
```

`timeoutMs` is relative to call start. `signal` and `timeoutMs` are optional on
`convert`, `convertToMessages`, and `warmup`. Per-call uploaders override the optional
factory uploader.

`close()` rejects new work immediately. Its default is bounded drain; use
`close({ behavior: "cancel" })` to request cooperative cancellation. `status()` reports
the converter state, active/queued work, and retained upload bytes. Async disposal uses a
finite cancel timeout.

## Preserve built-ins while extending

```ts
// snippet: compile
import type { UrlImageRenderer } from "slackmark";
import { createNodeConverter } from "slackmark-node";

declare const plantUmlService: {
  render(source: string, options: { readonly signal?: AbortSignal }): Promise<string>;
};

const plantUml: UrlImageRenderer = {
  id: "plantuml",
  output: "url",
  canRender: ({ lang }) => lang === "plantuml",
  render: async ({ source, altText }, context) => {
    const imageUrl = await plantUmlService.render(source, {
      signal: context.signal,
    });
    return { kind: "url", imageUrl, altText };
  },
};

const converter = createNodeConverter({
  additionalRenderers: [plantUml],
  upload: { concurrency: 2, maxQueueSize: 16 },
});
```

Additional renderers run after local Mermaid and KaTeX. Native Slack Mermaid charts run
before every image renderer. Duplicate IDs are rejected. Use universal
`slackmark.createConverter()` only when replacing the complete renderer list.

## Receipts and errors

`degradations` describe content fallback or substitution. `receipts` separately preserve
external upload effects, including failed attempts later hidden by renderer recovery.
Receipts can contain sensitive Slack file IDs; handle them as operational data.

Caller abort, deadline, and shutdown are distinct typed errors. Cleanup or shutdown
timeouts include the known receipts and a `status()` snapshot. A timeout rejects the
caller promptly but cannot kill an arbitrary renderer or uploader promise; queue slots and
retained bytes remain accounted until that underlying promise settles.

Advanced renderers and Puppeteer seams live at `slackmark-node/renderers` and
`slackmark-node/puppeteer`.

## License

MIT © Siraj. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
