# slackmark

## 0.6.0

### Minor Changes

- [#70](https://github.com/SirajChokshi/slackmark/pull/70) [`01d095a`](https://github.com/SirajChokshi/slackmark/commit/01d095a021d290d233d65bb850b3b60127fb7a88) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Route configured image renderers through Mermaid, display math, and generic code fences. Renderers declare a correlated URL/bytes output contract, execution receives an internal `OperationContext`, high-level conversion accepts relative `timeoutMs`, and immutable upload `receipts` preserve external effects independently from content degradations.

### Patch Changes

- [#70](https://github.com/SirajChokshi/slackmark/pull/70) [`01d095a`](https://github.com/SirajChokshi/slackmark/commit/01d095a021d290d233d65bb850b3b60127fb7a88) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix three defects that only appeared in built or long-form output.

  - Error identity now survives entry boundaries. Each published entry bundles its own copy
    of the error classes, so an abort raised inside `slackmark/slack` failed an `instanceof`
    check made from `slackmark` and was silently demoted to a content degradation on the
    `convertWithContext` seam. The classes carry a registry-symbol brand, and `slackmark`
    exports `isOperationError` / `isConfigurationError` and `slackmark/slack` exports
    `isSlackUploadError` for consumers with the same problem. `instanceof` keeps working
    within one entry.
  - Single-dollar inline math is off by default. `enableMath` no longer reads `$200/mo
versus $350/mo` as math, which deleted both dollar signs and restyled the span as code
    in blocks and in the notification text. `$$…$$` is unchanged; set the new
    `enableInlineMath: true` to restore `$x$`.
  - The 50-block budget is charged against emitted blocks rather than source nodes. A run of
    60 paragraphs coalesces into one block but previously dropped the last ten.

- [#82](https://github.com/SirajChokshi/slackmark/pull/82) [`6c9a240`](https://github.com/SirajChokshi/slackmark/commit/6c9a2406a0fd5161120f38cab00ca3a6587f8e38) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove internal project narrative from the published READMEs. Documentation links no
  longer explain the repository's own hosting situation, the `react-blockkit` type notes
  no longer read as a maintainer to-do, and the coverage and style-baseline pointers
  describe what those documents contain rather than the review that produced them. No
  documented behaviour changes.

- [#59](https://github.com/SirajChokshi/slackmark/pull/59) [`ec3b2cd`](https://github.com/SirajChokshi/slackmark/commit/ec3b2cde5b89c4df576bae95ec66c78ce87ee0f8) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Core now builds with tsdown (tsup's maintained successor); no API or behavior changes.

## 0.5.0

### Minor Changes

- [#55](https://github.com/SirajChokshi/slackmark/pull/55) [`f2ce869`](https://github.com/SirajChokshi/slackmark/commit/f2ce869d6d3af58f21ca4d99ad41b0382c85a3b2) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove the unused `richText` capability flag (it was never read by adapters) and reword math degradation reasons so they no longer imply configuring a renderer would change output

- [#56](https://github.com/SirajChokshi/slackmark/pull/56) [`b923466`](https://github.com/SirajChokshi/slackmark/commit/b923466853f2c88276b42a96c6e3cfb1e08e2043) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - validateBlocks now rejects invalid rich text link URLs, empty element arrays, and validates container children recursively including cumulative chart/char budgets — payloads Slack itself rejects

## 0.4.0

### Minor Changes

- [#42](https://github.com/SirajChokshi/slackmark/pull/42) [`d5f72cd`](https://github.com/SirajChokshi/slackmark/commit/d5f72cdffd980dc529ae6e322a6072aac781128c) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Emoji shortcodes now convert liberally: every well-formed `:name:` token becomes a rich text `emoji` element instead of only a 36-name curated subset. This covers Slack's full standard set and custom workspace emoji (`:party-parrot:`); Slack renders a literal `:name:` fallback for names a workspace doesn't know. Word-boundary guards prevent misparsing times and ratios (`12:30:45` stays text). Previously, shortcodes outside the curated set rendered as literal colons in Slack.

### Patch Changes

- [#23](https://github.com/SirajChokshi/slackmark/pull/23) [`54b835f`](https://github.com/SirajChokshi/slackmark/commit/54b835f20b7cc12ecfed3ba0fa9be95d0898d8f0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Duplicate link reference and footnote definitions now follow CommonMark first-wins semantics instead of last-wins. Previously `[r]: url1` followed by `[r]: url2` resolved references to `url2` (GitHub renders `url1`), and a duplicated footnote identifier silently replaced the first body with the last one. Ignored duplicates now emit a degradation.

- [#36](https://github.com/SirajChokshi/slackmark/pull/36) [`595a0a4`](https://github.com/SirajChokshi/slackmark/commit/595a0a4ae67c900d6ec0812c9ae8a37400aeff60) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Align the shared Block Kit type surface so `slackmark` converter output satisfies `react-blockkit`'s typed input in strict positions (`satisfies BlockKitData`, `readonly RenderableBlock[]`), matching the documented pairing.

  - `slackmark` narrows fields to the domains Slack accepts and the converter emits: rich text `border` is `0 | 1` (was `number`), `header.level` is `1 | 2 | 3 | 4` (was `number`; `validateBlocks` already rejected other values), `image` requires exactly one of `image_url` or `slack_file` (both were optional), and `container.child_blocks` excludes blocks Slack rejects as children (`markdown`, `data_table`, `data_visualization`, nested `container`).
  - `react-blockkit` accepts explicit `undefined` on optional properties of its hand-written block data interfaces, so `exactOptionalPropertyTypes` consumers (including `slackmark` output typed as `?: T | undefined`) assign cleanly — consistent with its `DeepReadonly`-derived types, which already did.

- [#31](https://github.com/SirajChokshi/slackmark/pull/31) [`1e4281e`](https://github.com/SirajChokshi/slackmark/commit/1e4281e1f589dcb3ac23bd2e2d3b5e8bbeaa7fdf) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Notification text for rich text `date` elements without a fallback now renders the timestamp deterministically in UTC (mirroring the renderer's token semantics) instead of dumping the raw format string (e.g. `{date_short} at {time}`) into the message preview. Unknown tokens degrade to the ISO date; out-of-range instants fall back to the raw timestamp.

- [#30](https://github.com/SirajChokshi/slackmark/pull/30) [`6f317e3`](https://github.com/SirajChokshi/slackmark/commit/6f317e38c85ead7201205ed40ec84cf106d67dd4) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix inline HTML handling: formatting tags (`<b>`, `<i>`, `<em>`, `<strong>`, `<s>`, `<del>`, `<code>`) now style the text they wrap. remark splits `<b>bold</b>` into separate html/text/html nodes, so the styles silently never applied. Unknown tags such as `<kbd>` are stripped cleanly with a degradation instead of leaking fragments like `kbd>` into the output, and self-closing `<br/>` renders as a line break.

- [#25](https://github.com/SirajChokshi/slackmark/pull/25) [`9182063`](https://github.com/SirajChokshi/slackmark/commit/918206366e97ff6f3ce725cdca69bf44feea67cf) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Never emit Slack-invalid link URLs: rich text `link` elements require absolute http(s)/mailto URLs, so relative markdown links (`[x](#frag)`, `[x](/path)`), anchors with relative hrefs, and non-embeddable images with non-http(s) URLs now degrade to text with the URL preserved as a suffix (with a degradation record) instead of producing payloads Slack rejects with `invalid_blocks`. The lone-image section fallback likewise stops emitting mrkdwn `<url|label>` links for invalid URLs, and a nested `<a>` no longer drops the outer anchor's collected label.

- [#39](https://github.com/SirajChokshi/slackmark/pull/39) [`a253f76`](https://github.com/SirajChokshi/slackmark/commit/a253f768d4020bdb577f7ac834e2cc0d28bc26df) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - `@handle` mention detection no longer swallows sentence punctuation: a trailing dot ("ping @sarah.") is left outside the handle so the resolver receives `sarah` and the mention resolves; handles still allow interior dots (`@john.doe`), and dot-led tokens (`@.hidden`) stay literal text.

- [#22](https://github.com/SirajChokshi/slackmark/pull/22) [`7a2266f`](https://github.com/SirajChokshi/slackmark/commit/7a2266f8ffe355e46ad74655a3132eb65f9972cb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix nested list ordering: nested sublists now emit directly after their parent item (Slack's flat indent model) instead of after all of the parent list's items, and ordered lists resume numbering with the correct `offset` after a nested list. Applies to both the list adapter and the task-list unicode fallback.

- [#24](https://github.com/SirajChokshi/slackmark/pull/24) [`f7d710d`](https://github.com/SirajChokshi/slackmark/commit/f7d710da5dfd32ce766efea3196efce4367299eb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Scope image renderer and Slack uploader failures to the mermaid fence they occur in. Previously a throwing `ImageRenderer.render` or `SlackUploader.upload` escaped to the converter's top-level guard and degraded the entire document to a single plain-text section; now the failure records a degradation and the fence falls back to its preformatted source while the rest of the document converts normally.

- [#27](https://github.com/SirajChokshi/slackmark/pull/27) [`10b4c12`](https://github.com/SirajChokshi/slackmark/commit/10b4c12ca094168b0b1b1f27cb0b6e48b248bf4a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Table cells now run through the shared inline pipeline, so raw Slack entity tokens (`<@U…>`, `<#C…>`, `<!here>`, `<!date^…>`), emoji shortcodes, labeled links, and resolver-based `@mentions` inside cells convert to rich text elements instead of landing in `raw_text` as literal source text. Cells that reduce to one unstyled text run keep the compact `raw_text`/`raw_number` shapes, and `data_table` header rows stay `raw_text` per Slack's constraint.

- [#33](https://github.com/SirajChokshi/slackmark/pull/33) [`d7be4b9`](https://github.com/SirajChokshi/slackmark/commit/d7be4b9da2d59dfc8d38d0185da85dfdb213ab22) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Normalize ragged GFM table rows to the header column count before emitting Slack table blocks: shorter rows gain empty cells and excess cells are dropped (with a degradation), matching the GFM spec. Previously ragged rows reached the `table` block misaligned against `column_settings`.

- [#32](https://github.com/SirajChokshi/slackmark/pull/32) [`f3d3c11`](https://github.com/SirajChokshi/slackmark/commit/f3d3c11af5b11ec3a6806443a58b22126794bf26) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Unknown capability preset names now throw `ConfigurationError` instead of silently resolving to `latest`. A typo like `capabilities: "consrvative"` previously enabled every capability — the most permissive preset — with no signal; invalid `overflow` and `strategy` values already failed fast, so preset names now follow the same contract. The error lists the valid preset names.

- [#26](https://github.com/SirajChokshi/slackmark/pull/26) [`0457e09`](https://github.com/SirajChokshi/slackmark/commit/0457e091ab72ab8f4375fddd21b035be95531f9c) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Footnotes referenced only from other footnote bodies are now rendered (GitHub lists them too); previously their content silently vanished. Nested footnote references inside footnote bodies now keep their `[n]` markers instead of being dropped from the text. Cycles and self-references are handled without loss.

- [#20](https://github.com/SirajChokshi/slackmark/pull/20) [`727e156`](https://github.com/SirajChokshi/slackmark/commit/727e1569ddafde8d6e79cbb714b783ffcec7eb88) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Truncation no longer splits UTF-16 surrogate pairs. Every clamp/truncation site (section text, image alt/title, chart labels and titles, data_table caption, container title, footnote context, notification text, markdown-block chunking) previously cut on code-unit boundaries and could emit a lone surrogate — malformed UTF-16 that Slack rejects with `invalid_blocks`. Cuts now back off one unit when they would land mid-pair.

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
