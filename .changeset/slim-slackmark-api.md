---
"slackmark": minor
---

BREAKING: Remove unused public API ahead of the 0.3.0 release.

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
