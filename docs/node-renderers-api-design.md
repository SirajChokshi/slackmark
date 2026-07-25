# Node image rendering: final API design

Status: implemented in the draft PR stack on 2026-07-24.

## Decisions

- `slackmark` remains universal; Node rendering ships as `slackmark-node`.
- Local Mermaid uses `mermaid@11.16.0` in a controlled browser harness, not Mermaid CLI
  internals.
- Math uses `katex@0.18.1`; both share `puppeteer@25.3.0`.
- Satori remains rejected because it would add a second layout/font system without
  matching Mermaid and KaTeX browser output.

Mermaid and KaTeX are MIT; Puppeteer is Apache-2.0. Chrome binaries retain their own
distribution/platform requirements.

## High-level operation API

```ts
interface OperationOptions {
  readonly signal?: AbortSignal;
  /** Relative milliseconds from call start. */
  readonly timeoutMs?: number;
}
```

`convert`, `convertToMessages`, `warmup`, and `close` accept optional relative operation
options. Callers never construct absolute timestamps or write explicit `undefined`
fields. Signal/timeout are not reusable factory defaults.

Node orchestration converts these values once to an internal collaborator context:

```ts
interface OperationContext {
  readonly signal: AbortSignal | undefined;
  readonly deadlineMs: number | undefined;
}
```

Caller timeout rejects promptly. Cancellation is cooperative: arbitrary JavaScript
promises cannot be killed. Render/upload slots and retained upload bytes remain accounted
until the underlying promise settles; sync throws follow the same settlement path.
Each operation clones external typed abort reasons into a fresh carrier, so shared
signals or collaborator error instances cannot cross-contaminate receipts.

## Renderer contract

```ts
interface ImageRenderer<TOutput extends "url" | "bytes" | "both"> {
  readonly id: string;
  readonly output: TOutput;
  canRender(request: RenderRequest): boolean;
  render(
    request: RenderRequest,
    context: OperationContext,
  ): Promise<RendererImage<TOutput> | null>;
}
```

`UrlImageRenderer`, `BytesImageRenderer`, and `BothImageRenderer` preserve return-kind
correlation. Core snapshots descriptors, catches throwing getters, rejects duplicate
effective IDs, and enforces every non-null result against `output`.

Result `altText` is an optional override; request alt text is the default. URL results
must be absolute HTTPS, contain no credentials, and fit Slack's length limit. Byte
results must be nonempty, at most 10 MiB, have matching PNG/JPEG/GIF magic and MIME, and
use a safe filename.

Missing uploader handling is deferred until a valid byte result exists. `null` and later
URL renderers may recover. If no renderer succeeds after a valid byte result, conversion
throws terminal `ConfigurationError`.

## Node extension API

```ts
const converter = createNodeConverter({
  capabilities: "latest",
  rendering: { concurrency: 2, maxQueueSize: 32 },
  upload: { concurrency: 2, maxQueueSize: 16 },
  additionalRenderers: [plantUmlRenderer],
  uploader: defaultUploader,
});
```

Effective order is native Slack Mermaid charts, local Mermaid, local KaTeX, then
`additionalRenderers`. Additional IDs may not collide with built-ins or each other.
Per-call uploader wins over the optional factory uploader. The factory never owns or
posts through a Slack client. Full replacement remains
`slackmark.createConverter({ renderers })`.

## Receipts

`ConversionResult` and `ConversionMessagesResult` contain immutable `receipts`.
Degradations only describe content fallback, truncation, omission, or substitution.

Each upload receipt preserves:

- provider, renderer, and filename;
- phase (`requested`, `allocated`, `uploaded`, `completed`, `shared`, or `unknown`);
- file ID and sharing state;
- processing (`not-requested`, `pending`, `verified`, or `unverified`);
- HTTP status, `Retry-After`, and provider code;
- retry safety (`never`, `safe`, or `may-duplicate`).

Receipts survive later renderer success, source fallback, and typed errors when known.
They are sensitive operational data because they may contain private file IDs.

Prompt errors expose a frozen snapshot plus a non-rejecting `settledReceipts` promise
owned by that operation. Final multiplicity preserves distinct identical attempts.
Completed operation receipts are not retained on the long-lived converter.

Polling failure after completion returns the completed file with
`processing: "unverified"`; it never triggers replacement rendering/upload.
One absolute polling deadline bounds every file-info request, body read, and sleep.

## Lifecycle

```ts
await converter.close({
  behavior: "drain", // or "cancel"
  timeoutMs: 5_000,
});
```

Close stops admission immediately. Drain waits for accepted underlying work. Cancel
signals accepted work and still tracks it until settlement. Timeout raises
`NodeShutdownTimeoutError` with known receipts and a status snapshot. `status()` exposes
state, active/queued work, and retained upload bytes. Async disposal uses a finite cancel
timeout. The first valid close promise wins; failure leaves terminal `close-failed`
state.

Browser launch accounting follows the raw launcher promise. A prompt timeout cannot
permit an overlapping replacement launch; abandoned late success is force-closed once,
and never-settling launch makes bounded close fail truthfully.

## Security

- Isolated browser context per render.
- Browser egress denied by proxy and request interception.
- Mermaid strict security, fixed secure keys, deterministic IDs, source/edge limits, no
  console forwarding.
- KaTeX local assets, `trust: false`, bounded expansion/size, browser-side parsing.
- PNG structure/dimensions/output limits checked before upload.
- Browser disconnects are retryable on a fresh browser; context close is requested
  immediately on cancellation.
- Immediate or timed-out context cleanup invalidates and force-closes the matching
  browser; `NodeRenderStage` keeps launch/create/layout/output/cleanup stages distinct.

## Conformance and release gates

CI executes built `slackmark` artifacts under Node, Bun, Deno, workerd, and a browser
bundler. Missing fixtures/runtimes fail; there is no skip path.

Two external release blockers remain:

1. bootstrap the first npm publish before OIDC Trusted Publisher setup;
2. run the private-file Slack probe and confirm the no-`channel_id` `slack_file.id` path
   renders in a real workspace.

A verified unauthenticated public docs domain is a separate hosting blocker; public
README links use the GitHub source until that exists.
