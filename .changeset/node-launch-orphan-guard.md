---
"slackmark-node": patch
---

Stop a cancelled cold start from orphaning a browser, and use the new cross-entry error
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
