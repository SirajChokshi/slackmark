# slackmark

## 0.3.0

### Minor Changes

- [#19](https://github.com/SirajChokshi/slackmark/pull/19) [`66f19f9`](https://github.com/SirajChokshi/slackmark/commit/66f19f9f10296ee40951128513e4afd93dd4f1a5) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Raw Slack entity syntax in markdown now converts to native rich text elements instead of passing through (or being mangled) as literal text. `<@U…>`, `<#C…|label>`, `<!subteam^S…>`, `<!here>`, `<!channel>`, `<!everyone>`, and `<!date^ts^format^url|fallback>` become `user`, `channel`, `usergroup`, `broadcast`, and `date` elements — no resolvers required, since these tokens already carry Slack IDs. Slack-style labeled autolinks (`<https://url|label>`) split into proper link elements. Previously `<@U123>` rendered literally in Slack (rich text is never re-parsed as mrkdwn) and `<!here>` was silently mangled to `!here>`.

- [#17](https://github.com/SirajChokshi/slackmark/pull/17) [`67a7182`](https://github.com/SirajChokshi/slackmark/commit/67a71828edfe496960f944e56f99272fa4b19aa6) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - BREAKING: Remove unused public API ahead of the 0.3.0 release.

  - Replace `BudgetLedger.tryReserveBlocks(count)` with `tryReserveClaim({ blocks: count })`.
  - Replace `BudgetLedger.tryReserveTableChars(chars)` with `tryReserveClaim({ tableChars: chars })`.
  - Replace `BudgetLedger.tryReserveDataTableChars(chars)` with `tryReserveClaim({ dataTableChars: chars })`.
  - Replace `BudgetLedger.tryReserveMarkdownChars(chars)` with `tryReserveClaim({ markdownChars: chars })`.
  - Replace `BudgetLedger.tryReserveChart()` with `tryReserveClaim({ chart: true })`.
  - Replace `BudgetLedger.tryReserveTotalChars(chars)` with `tryReserveClaim({ totalChars: chars })`.
  - Replace `BudgetLedger.remainingBlocks()` with `ledger.maxBlocks - ledger.snapshot().blocks`.
  - Replace `ConversionContext.withPath` and `withPrecedingHeading` by constructing a context with the desired `path` or `precedingHeading`.
  - Replace `MermaidChartParser.diagramType` dispatch with the parsed AST's `kind`.
  - `MermaidPieAst.showData` and `MermaidXyChartAst.yMin` / `yMax` have no replacement because chart generation never consumed them.
  - Replace the `OverflowModes` and `ConversionStrategies` aliases with `OverflowMode` and `ConversionStrategy`.

## 0.2.0

### Minor Changes

- [#4](https://github.com/SirajChokshi/slackmark/pull/4) [`d5d478a`](https://github.com/SirajChokshi/slackmark/commit/d5d478af592f014cf626f339f9a41fa4695e8ade) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Add opt-in Kroki, mermaid.ink, CodeCogs, and QuickChart URL renderers, plus a fetch-based Slack external file uploader that waits for image processing.

### Patch Changes

- [#7](https://github.com/SirajChokshi/slackmark/pull/7) [`b8b04d1`](https://github.com/SirajChokshi/slackmark/commit/b8b04d1f27ed941389b0baf4baa6c8a0ee728504) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Internal flattening: `SlackMarkConverter`'s constructor deps no longer accept the unused `adapters` field (it was never read — adapters are wired through `AdapterRegistry` by `createConverter`). No runtime behavior changes.
