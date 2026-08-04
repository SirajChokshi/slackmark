# Node image rendering API design

Status: accepted

This ADR records the stable reasons behind the `slackmark-node` boundary. Current
option defaults, lifecycle behavior, operating guidance, and release gates live in the
linked documentation rather than being duplicated here.

## Decisions

- `slackmark` stays universal and performs no Node-specific rendering. Chromium-backed
  Mermaid and KaTeX rendering ships in the separate `slackmark-node` package.
- Mermaid and KaTeX use their installed browser assets in a controlled Puppeteer
  harness. Mermaid CLI internals are not an API boundary.
- Both renderers share one browser layout system. Satori was rejected because it would
  add a second font/layout stack without matching Mermaid or KaTeX browser output.
- The converter owns its rendering runtime, but uploaders are borrowed collaborators.
  Posting messages remains the application's responsibility.

This keeps core portable while giving Node applications deterministic local assets and
one reusable Chromium lifecycle. Mermaid and KaTeX are MIT-licensed, Puppeteer is
Apache-2.0, and downloaded Chrome binaries retain their own distribution requirements.

## Operation and renderer contracts

High-level calls accept relative operation controls:

```ts
interface OperationOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}
```

Those controls become an absolute context shared by execution collaborators:

```ts
interface OperationContext {
  readonly signal: AbortSignal | undefined;
  readonly deadlineMs: number | undefined;
}
```

`OperationContext` is a public, low-level collaborator context exported for
`ImageRenderer` and `SlackUploader` implementations. Application callers normally pass
`OperationOptions`; they do not calculate deadlines themselves.

Renderers declare a stable ID and an output kind (`url`, `bytes`, or `both`). The type
system correlates that declaration with the return shape, while runtime validation
still defends JavaScript callers and untrusted collaborators. URL results must be
credential-free HTTPS within Slack's limit. Byte results must have a safe filename,
supported MIME type, matching PNG/JPEG/GIF signature, and bounded size.

A valid byte result does not immediately fail when no uploader is present: later
renderers may still produce a URL. Missing upload configuration becomes terminal only
after the renderer chain cannot recover. This preserves ordered fallback without hiding
a configuration error.

## Lifecycle rationale

Cancellation is cooperative because JavaScript cannot kill an arbitrary collaborator
promise. Prompt timeout or abort can reject the caller while render/upload slots and
retained bytes remain accounted until underlying work settles.

Closing stops new work immediately. Drain waits for accepted work; cancel signals it and
still tracks settlement. Browser launch and context cleanup remain accounted so a timed
out launch cannot race a replacement browser or silently leak a late browser process.

Receipts are separate from degradations: degradations describe content changes, while
receipts preserve external upload effects and retry safety. This separation prevents a
later renderer success from erasing evidence of an earlier upload attempt.

## Security rationale

- Each render uses an isolated browser context with a restrictive CSP.
- Browser egress is denied by launch proxy policy and request interception; scripts,
  styles, fonts, and Mermaid/KaTeX assets come from installed package bytes.
- Mermaid runs in strict mode with fixed secure keys, deterministic IDs, and bounded
  source and edge counts.
- KaTeX runs with `trust: false` and bounded source, expansion, and element size.
- Dimensions, PNG structure, and output bytes are checked before upload.
- Cancellation requests context cleanup; failed or timed-out cleanup invalidates and
  force-closes the matching browser rather than returning it to the pool.
- Renderer errors expose fixed codes and stages instead of source or collaborator
  response bodies.

## Current documentation

- Public contracts: [ImageRenderer API](../apps/site/src/docs/slackmark/reference/node-rendering-advanced.mdx)
  and [Node converter](../apps/site/src/docs/slackmark/reference/create-node-converter.mdx)
- Operations: [Production](../apps/site/src/docs/slackmark/rasterize-content/production.mdx)
  and [Upload to Slack](../apps/site/src/docs/slackmark/rasterize-content/upload-to-slack.mdx)
- Release/versioning process: [Changesets guide](../.changeset/README.md)
- Contributor workflow and current external release checks:
  [CONTRIBUTING.md](../CONTRIBUTING.md)
