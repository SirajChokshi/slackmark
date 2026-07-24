# Node image rendering: final API design

Status: implemented in the draft PR stack on 2026-07-24.

## Decision summary

- Publish the Node-only package as `slackmark-node`; keep `slackmark` universal.
- Use `mermaid@11.16.0` directly in a slackmark-owned browser harness. Do not call
  `@mermaid-js/mermaid-cli` internals.
- Use `katex@0.18.1` inside the same isolated browser boundary.
- Use `puppeteer@25.3.0` and one lazy shared browser with isolated contexts.
- Keep Satori rejected: reproducing Mermaid and KaTeX browser layout/fonts in an
  SVG/JSX renderer adds a second layout system without removing the hard font and
  compatibility problems.

Mermaid and KaTeX are MIT licensed; Puppeteer is Apache-2.0. Deployed Chrome binaries
have their own distribution terms and platform dependencies. The package records
third-party notices and requires Node.js 22.12 or newer.

## Core contract

`RenderRequest` is data only:

```ts
interface RenderRequest {
  readonly lang: string;
  readonly source: string;
  readonly altText: string;
}
```

Cancellation and deadlines enter only at execution seams:

```ts
interface OperationControl {
  readonly signal: AbortSignal | undefined;
  readonly deadlineMs: number | undefined; // absolute Unix timestamp
}

interface ImageRenderer {
  readonly id: string;
  canRender(request: RenderRequest): boolean;
  render(
    request: RenderRequest,
    control: OperationControl,
  ): Promise<(RenderedImage & { readonly altText: string }) | null>;
}

interface SlackUploader {
  upload(
    image: BytesImage,
    control: OperationControl,
  ): Promise<{ readonly fileId: string }>;
}
```

Renderers do not predeclare output capability. Core validates the returned discriminated
union at runtime. A byte result without an uploader does not reject configuration: core
records that attempt, continues the renderer chain, and falls back to readable source if
nothing succeeds.

Renderer attempts are ordered. `null` is a silent decline. Failures are buffered and
discarded when a later renderer succeeds; only a terminal fallback emits them.

`Degradation` keeps its five primary fields stable. Optional machine metadata is nested:

```ts
interface DegradationDetails {
  readonly code?: string;
  readonly stage?: string;
  readonly retryable?: boolean;
  readonly rendererId?: string;
  readonly sideEffect?: {
    readonly state: "allocated" | "uploaded" | "completed" | "shared";
    readonly fileId: string;
    readonly retryMayDuplicate: boolean;
  };
}
```

The upload state is monotonic and represents the furthest irreversible step. Caller
abort, absolute-deadline expiry, and shutdown are typed operational exceptions and never
degradations. `ConfigurationError` is reserved for caller/programmer misuse; Slack auth,
transport, and service failures are not reclassified as configuration errors.

Renderer arrays are cloned and frozen during option resolution. Core contains no Node
built-ins or browser dependencies.

## High-level Node API

```ts
const converter = createNodeConverter({
  rendering: {
    concurrency: 2,
    maxQueueSize: 32,
    uploadConcurrency: 2,
    maxPendingUploads: 16,
  },
});

const result = await converter.convert(markdown, {
  control: {
    signal,
    deadlineMs: Date.now() + 30_000,
  },
  uploader,
});

await converter.close({
  signal: undefined,
  deadlineMs: Date.now() + 5_000,
});
```

The factory owns exactly `[MermaidRenderer, KatexRenderer]`. It accepts neither an
uploader nor custom renderers. Credentials are per conversion. Custom composition uses
`slackmark.createConverter()` plus `slackmark-node/renderers` and
`slackmark-node/puppeteer`.

The package root exports the creator, happy-path types, and public errors. Advanced
renderers and Puppeteer seams stay on subpaths.

## Lifecycle and load invariants

- `warmup(control)` launches Chromium and loads Mermaid/KaTeX assets through the same
  bounded FIFO render scheduler used by normal jobs.
- Render and upload queues have bounded admission and FIFO order.
- One absolute `OperationControl` spans parsing, queue wait, rendering, and upload.
- `close(control)` is idempotent. It stops admission, rejects queued work with typed
  shutdown, aborts active work, bounds cleanup, and force-closes the browser at most once.
- Caller abort, deadline, shutdown, and cleanup failure remain distinguishable.
- A hung custom renderer/uploader cannot retain a scheduler slot after its control fires.

## Browser and content security

- Every job gets a new browser context.
- Context proxy settings deny external egress, including loopback bypass.
- Mermaid uses strict security, fixed secure keys, deterministic IDs, source/edge limits,
  CSP, request interception, and no console forwarding.
- KaTeX uses local script/CSS/font bytes, `trust: false`, bounded expansion/size, and
  browser-side parsing so cancellation can stop CPU-heavy work.
- Both paths validate source length, pixel dimensions, PNG signature/IHDR, and output
  byte count.
- Deterministic filenames derive from source plus rendering options.

## Slack upload behavior

`FetchSlackUploader` implements Slack's external upload flow:

1. `files.getUploadURLExternal`
2. byte upload
3. `files.completeUploadExternal`
4. optional `files.info` processing poll

Each request and JSON body read is bounded. `files.info` with `file: false` means “not
processed” and never success. Upload concurrency is bounded separately from rendering.
The happy path does not pass `channel_id`; posting the returned Block Kit message is a
separate action.

## Deployment

Long-lived services should create one converter per process, optionally warm it, and
close it on shutdown. Warm serverless instances may cache the converter; one-shot
functions pay browser startup and need sufficient memory, writable cache space, and
Chromium shared libraries. Workers, edge isolates, browsers, and Bun are unsupported by
`slackmark-node`; universal `slackmark` remains portable to those runtimes.

## Release gates

Exactly two external blockers remain:

1. Bootstrap the first npm publish of `slackmark-node` before configuring OIDC Trusted
   Publisher.
2. Run the live private-file probe against a real Slack workspace and confirm that the
   shipped no-`channel_id` upload path renders its returned `slack_file.id` block.

All other gates are automated: core universal/fuzz tests, Node unit and real-Chromium
integration tests, docs links and compiled snippets, example typecheck/smoke, packed
consumer typecheck, publint, and ESM type-resolution checks.
