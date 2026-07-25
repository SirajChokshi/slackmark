# slackmark-node

## 0.1.0

### Minor Changes

- [#71](https://github.com/SirajChokshi/slackmark/pull/71) [`f4e2de9`](https://github.com/SirajChokshi/slackmark/commit/f4e2de9d5c6b2aecb705d0412ce05097b1ba89db) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Add Node.js Mermaid and KaTeX PNG renderers, a shared bounded Puppeteer runtime, and a resource-owning converter. The ergonomic API supports relative `timeoutMs`, ordered `additionalRenderers`, operation-scoped prompt/final receipts, strict owned options, truthful underlying settlement accounting, and drain/cancel shutdown with `close-failed` status.

### Patch Changes

- [#71](https://github.com/SirajChokshi/slackmark/pull/71) [`f4e2de9`](https://github.com/SirajChokshi/slackmark/commit/f4e2de9d5c6b2aecb705d0412ce05097b1ba89db) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop a cancelled cold start from orphaning a browser, and use the new cross-entry error
  guards.

  `PuppeteerBrowserLauncher` raced Puppeteer's `launch()` against the operation context and
  rejected when the operation ended, leaving `launch()` in flight with nothing holding the
  Chromium it eventually produced. It now kills that browser before reporting the failure,
  which also means the runtime cannot finish `close()` while a browser is still coming up.
  The operation signal is still deliberately kept out of Puppeteer's own launch options so
  one caller's abort cannot kill a browser other callers are waiting on. The launch entry
  point is injectable as `PuppeteerLaunch` so the guard is testable without a real Chromium.

  Error classification now uses `isOperationError` / `isConfigurationError` from `slackmark`
  rather than `instanceof`, so an error raised inside `slackmark/slack` — the default
  uploader — is classified correctly instead of being treated as a render failure.

  `createNodeConverter` forwards the new `enableInlineMath` option. It still forces
  `enableMath: true`, but single-dollar spans are no longer read as math, so `$200/mo`
  survives conversion.

- [#82](https://github.com/SirajChokshi/slackmark/pull/82) [`6c9a240`](https://github.com/SirajChokshi/slackmark/commit/6c9a2406a0fd5161120f38cab00ca3a6587f8e38) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove internal project narrative from the published READMEs. Documentation links no
  longer explain the repository's own hosting situation, the `react-blockkit` type notes
  no longer read as a maintainer to-do, and the coverage and style-baseline pointers
  describe what those documents contain rather than the review that produced them. No
  documented behaviour changes.

- [#81](https://github.com/SirajChokshi/slackmark/pull/81) [`9fb9aaf`](https://github.com/SirajChokshi/slackmark/commit/9fb9aafd44027e36729963aba9c167808b871e85) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix the custom-renderer example in the README: the illustrative rendering service now
  declares `signal?: AbortSignal | undefined`, so the snippet compiles under
  `exactOptionalPropertyTypes` like the rest of the repo. `OperationContext.signal` is
  `AbortSignal | undefined`, which the previous `signal?: AbortSignal` parameter rejected.
- Updated dependencies [[`01d095a`](https://github.com/SirajChokshi/slackmark/commit/01d095a021d290d233d65bb850b3b60127fb7a88), [`6c9a240`](https://github.com/SirajChokshi/slackmark/commit/6c9a2406a0fd5161120f38cab00ca3a6587f8e38), [`01d095a`](https://github.com/SirajChokshi/slackmark/commit/01d095a021d290d233d65bb850b3b60127fb7a88), [`ec3b2cd`](https://github.com/SirajChokshi/slackmark/commit/ec3b2cde5b89c4df576bae95ec66c78ce87ee0f8)]:
  - slackmark@0.6.0
