# slackmark

## 0.6.7

### Patch Changes

- [#251](https://github.com/SirajChokshi/slackmark/pull/251) [`ee9e78b`](https://github.com/SirajChokshi/slackmark/commit/ee9e78bb4568db29e0ed62deabdd5728048c652e) Thanks [@daniel-melanson](https://github.com/daniel-melanson)! - Keep a visible line break between coalesced Markdown paragraphs in Slack. Adjacent `rich_text_section`s were concatenated with no `\n`, so a blank line in the source rendered as one glued line.

- [#253](https://github.com/SirajChokshi/slackmark/pull/253) [`986e911`](https://github.com/SirajChokshi/slackmark/commit/986e9118375a89036a8df2b8ad4b35b86fdc24b0) Thanks [@daniel-melanson](https://github.com/daniel-melanson)! - Keep numbered labels such as `- 968. Dentistry of Mountain View` and non-sequential numbered lines as literal text instead of renumbering or nesting them as ordered lists.

## 0.6.6

### Patch Changes

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Omit empty rich_text text runs (including empty styled quote/code) with a degradation, and reject `text: ""` in `validateBlocks` so Slack-bound output cannot carry empty inline text.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject non-finite Mermaid numeric tokens before chart emission so outbound JSON remains finite. Oversized numbers fall back to source instead of serializing as `null`, and unsafe integer x-axis ranges are rejected before category generation.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep footnote markers in heading header text, and in data_table captions and mermaid titles copied from that heading.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Resolve link and image references case-insensitively when flattening phrasing to markdown, matching rich-text emission. Empty-label invalid markdown links now degrade to the URL the same way empty HTML anchors already did.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject Mermaid pie/xychart tokens that would JSON-mutate (`-0`, integers outside the safe range) and stop `validateBlocks` from branding Slack-invalid `-0` numbers or empty `container.child_blocks`.

- [#220](https://github.com/SirajChokshi/slackmark/pull/220) [`ceade9a`](https://github.com/SirajChokshi/slackmark/commit/ceade9af874ebd2c4e8e04e22334539bf8a0e0ce) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Bound GFM table parser work when a fenced block ends with its list or blockquote container, so mixed-container tables can no longer skip the complexity pre-scan.

## 0.6.5

### Patch Changes

- [#179](https://github.com/SirajChokshi/slackmark/pull/179) [`01196c2`](https://github.com/SirajChokshi/slackmark/commit/01196c2cd529bf6cedad3091d5d9a9dc9175cd3f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep native table output safe to post: omit unused column settings, use object placeholders before configured columns, and conservatively preserve legacy-table numeric content as `raw_text`. Data tables retain finite, JSON-roundtrippable `raw_number` values and fall back to exact lexical `raw_text` with structured degradations for non-finite or unsafe numbers.

## 0.6.4

### Patch Changes

- [#155](https://github.com/SirajChokshi/slackmark/pull/155) [`37a3a3c`](https://github.com/SirajChokshi/slackmark/commit/37a3a3c41cd7f568f2fb0bd219ab62f7ccacb1f0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Export the dependency and options types used by public class constructors.

- [#158](https://github.com/SirajChokshi/slackmark/pull/158) [`28d598c`](https://github.com/SirajChokshi/slackmark/commit/28d598c7b6e4c5ddad52220758f57eca41460549) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep a footnote divider with its context when splitting output across Slack messages.

- [#150](https://github.com/SirajChokshi/slackmark/pull/150) [`1ff80e3`](https://github.com/SirajChokshi/slackmark/commit/1ff80e34a74ab0d1d41150c03b33f93cd39b0381) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve ordered numbering and nested indentation in notification text for rich-text lists.

- [#174](https://github.com/SirajChokshi/slackmark/pull/174) [`80f4bc8`](https://github.com/SirajChokshi/slackmark/commit/80f4bc891c302b1273f161c36b9d31474fa77f65) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject malformed and future Block Kit shapes deterministically, and keep link,
  date, context-image, and renderer URL emission aligned with `validateBlocks` so
  invalid destinations cannot reach Slack.

- [#152](https://github.com/SirajChokshi/slackmark/pull/152) [`1093438`](https://github.com/SirajChokshi/slackmark/commit/1093438207f2f76c9fd376c8d8c8444ac9377763) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Report reference-style link and image URL losses across list, task-list, blockquote, and footnote flattening fallbacks.

- [#164](https://github.com/SirajChokshi/slackmark/pull/164) [`1392ab5`](https://github.com/SirajChokshi/slackmark/commit/1392ab5f4e8368ac744405c6da7e8938b8ccaf2a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve every upload receipt exposed by a failed uploader attempt instead of
  retaining only the first receipt.

- [#168](https://github.com/SirajChokshi/slackmark/pull/168) [`00779d5`](https://github.com/SirajChokshi/slackmark/commit/00779d5ddf4551dd5e88090dda0d7a1a476b9326) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve semantic whitespace in task-list Markdown notification text, including code and link or image labels.

- [#173](https://github.com/SirajChokshi/slackmark/pull/173) [`401e3a3`](https://github.com/SirajChokshi/slackmark/commit/401e3a30ac6aec576a97f76a4c97f31cc2152aae) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep custom parser root traversal bounded when AST children use hostile accessors
  or proxy iterators.

- [#163](https://github.com/SirajChokshi/slackmark/pull/163) [`e32ac7d`](https://github.com/SirajChokshi/slackmark/commit/e32ac7da5b51971db9b9dbeb330084befcab716c) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Generate byte-identical Kroki and Mermaid Ink renderer URLs across JavaScript runtimes.

- [#144](https://github.com/SirajChokshi/slackmark/pull/144) [`948c99f`](https://github.com/SirajChokshi/slackmark/commit/948c99f1a7c4bff8b0e941ee8a9325faea22f2b0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve escaped Markdown punctuation in task-list notification text.

- [#161](https://github.com/SirajChokshi/slackmark/pull/161) [`c4b38e7`](https://github.com/SirajChokshi/slackmark/commit/c4b38e74310517b3d4cca1212494e368878e263f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Recursively enforce table, data-table, Markdown, and chart budgets for container
  descendants when splitting or degrading messages, including aggregate chart claims.

## 0.6.3

### Patch Changes

- [#123](https://github.com/SirajChokshi/slackmark/pull/123) [`c29aba3`](https://github.com/SirajChokshi/slackmark/commit/c29aba3797a99d463f6dbdc09f440e7930d277ca) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep required Slack text fields non-empty when a single extended grapheme exceeds their limit.

- [#121](https://github.com/SirajChokshi/slackmark/pull/121) [`97094ad`](https://github.com/SirajChokshi/slackmark/commit/97094ad0a08c52ed177ecf628e537ffd540452f5) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve pipe-heavy CommonMark indented code while retaining GFM table complexity limits.

- [#109](https://github.com/SirajChokshi/slackmark/pull/109) [`2335d76`](https://github.com/SirajChokshi/slackmark/commit/2335d76fb93b3dccdd2cee1b5b9b416e61c8e1ba) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep extended grapheme clusters intact when truncating Slack fields or chunking
  markdown. Limits remain measured in UTF-16 code units, and markdown chunks still
  rejoin to the exact source text.

- [#111](https://github.com/SirajChokshi/slackmark/pull/111) [`0957ea0`](https://github.com/SirajChokshi/slackmark/commit/0957ea003818725c97806757688451eac7a93aa1) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Bound GFM table parsing work in both the public parser and converter, with an explicit parser error
  and a source-preserving conversion fallback for over-budget tables.

- [#110](https://github.com/SirajChokshi/slackmark/pull/110) [`ca6088e`](https://github.com/SirajChokshi/slackmark/commit/ca6088ef4fc0d5c578d4d2695033a19164c6ee35) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Accept valid unquoted Mermaid xychart categories in native Slack charts.

- [#114](https://github.com/SirajChokshi/slackmark/pull/114) [`7d2e54b`](https://github.com/SirajChokshi/slackmark/commit/7d2e54bf3e7089c877ad743029fa3c1b773e60f6) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve nested block structure when rendering complex task-list items.

- [#122](https://github.com/SirajChokshi/slackmark/pull/122) [`9cbdaf8`](https://github.com/SirajChokshi/slackmark/commit/9cbdaf8ca1cbf429ca1a150584fee09e40f19716) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep grapheme-safe truncation and markdown chunking fast on Node 20 by looking
  up only the requested chunk boundaries.

- [#117](https://github.com/SirajChokshi/slackmark/pull/117) [`3a5b81e`](https://github.com/SirajChokshi/slackmark/commit/3a5b81ec93b250c84ee2f28a3191e09243026a9b) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fall back from native Mermaid xycharts when normalized categories are empty or collide.

- [#113](https://github.com/SirajChokshi/slackmark/pull/113) [`529d730`](https://github.com/SirajChokshi/slackmark/commit/529d7308cc4e10aa8d012606f1068ea20e3dbeae) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep malformed and unknown Slack-like angle tokens literal in notification fallbacks while
  continuing to project recognized users, channels, user groups, broadcasts, dates, and links.

- [#119](https://github.com/SirajChokshi/slackmark/pull/119) [`f7dcc3b`](https://github.com/SirajChokshi/slackmark/commit/f7dcc3b1778dca9c6d408f9423c954efed0285d9) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep a first block attached to its item when serializing mixed task lists as Slack markdown.

- [#118](https://github.com/SirajChokshi/slackmark/pull/118) [`cfe3829`](https://github.com/SirajChokshi/slackmark/commit/cfe382991e1cdb2d5627e7b42c6d3d1df64a74da) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve escaped image alt text and literal inline/fenced code in notification fallbacks from markdown blocks.

- [#124](https://github.com/SirajChokshi/slackmark/pull/124) [`9987c9c`](https://github.com/SirajChokshi/slackmark/commit/9987c9cec33d917d1912b9d4200bd00a26ea00db) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Apply the GFM parser safety column limit to every table row, including body rows wider than their header.

- [#108](https://github.com/SirajChokshi/slackmark/pull/108) [`68ce072`](https://github.com/SirajChokshi/slackmark/commit/68ce0723ac0bb512c23e88b3c48f0afaefb827c9) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve escaped Markdown punctuation in task-list items while retaining real inline formatting.

- [#105](https://github.com/SirajChokshi/slackmark/pull/105) [`0893dea`](https://github.com/SirajChokshi/slackmark/commit/0893deaa596edba7ee3e4010c2e581677de18edc) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve meaningful task-list image alt text in notification and screen-reader fallback text without exposing Markdown image syntax or image URLs.

## 0.6.2

### Patch Changes

- [#99](https://github.com/SirajChokshi/slackmark/pull/99) [`f97a346`](https://github.com/SirajChokshi/slackmark/commit/f97a3461ac5e92d9cbf3810bbf21c0a6cbe04d9b) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix three defects in task list conversion.

  **Inline content is preserved instead of flattened.** `- [x] see [the manual](https://example.com/manual)`
  kept only `see the manual`, reporting the URL as a degradation. Both rungs now carry the
  link — Slack's `markdown` block renders `[label](url)`, and a `rich_text` section holds a
  real `link` element next to the unicode checkbox — and emit no degradation for it. The same
  change recovers reference links (`[label][ref]`), which were previously dropped silently,
  along with emphasis, strong, strikethrough and inline code. An autolink no longer reports a
  "URL dropped" degradation for a URL that was in the output all along.

  **A plain bullet in a mixed list is no longer rendered as an unchecked task.** `- plain item`
  inside a task list became `- [ ] plain item`, presenting work the author never wrote as
  unfinished. Plain items keep a plain bullet, matching the `rich_text` rung.

  **Slack entity syntax survives the notification text.** `- [x] task <@U123> x` produced a
  `text` fallback of `- [x] task <@U123 x`. Mentions, channel references, broadcasts, user
  groups, date tokens and labelled links all lost their closing bracket, and `<#C123|general>`
  also lost its `#`. They now read the same as they do everywhere else.

  Two losses are still reported, because they are still real:

  - An image on the `markdown` rung keeps its URL but renders as link text. This is now
    reported as `image → link` rather than `image → label_only`. The `rich_text` rung hoists
    images into real image blocks instead.
  - A table or code fence inside an item has no inline form on either rung, so URLs inside it
    are still flattened away and reported. The `rich_text` rung previously failed to report
    this; both rungs now do.

## 0.6.1

### Patch Changes

- [#94](https://github.com/SirajChokshi/slackmark/pull/94) [`2bd73f2`](https://github.com/SirajChokshi/slackmark/commit/2bd73f28ca408c9f18ae4722260a052b8eeaf2a8) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop losing link and image URLs when a block is flattened, and keep the flattened text readable.

  Several paths flatten a block into a plain text run, and `mdast-util-to-string` keeps only
  labels and alt text. Two things went wrong as a result.

  **URLs disappeared.** A link or image inside a GFM task list item lost its URL with an empty
  `degradations` array — `- [x] see [the manual](https://example.com/manual)` emitted
  `- [x] see the manual` and said nothing. The same happened in footnote bodies, and in four
  nested wrapper shapes (a table inside a blockquote, a block child of a list item, a table
  inside a list item, a list inside a blockquote) where only a generic flattening degradation
  was recorded. Task lists are ubiquitous in PR descriptions and agent-written markdown, so this
  was the most likely of the group to be hit. Every discarded URL now emits a `link`/`image`
  degradation naming it, extending the accounting that [#90](https://github.com/SirajChokshi/slackmark/pull/90)
  introduced for images inside links.

  **The surviving text ran together.** Descendants were concatenated with no separator, so a
  table in a blockquote became `"ab12"` and a two-paragraph footnote became
  `"para onepara two"`. Flattened tables now keep their cell and row separators, lists keep
  their bullets, and sibling blocks keep their newlines.

  This makes the loss visible and the text readable; it does not yet preserve the URLs
  themselves, which is a rendering change rather than a reporting fix.

- [#96](https://github.com/SirajChokshi/slackmark/pull/96) [`f2b6ebc`](https://github.com/SirajChokshi/slackmark/commit/f2b6ebc7494de4a62343fa8a1e1291ee9dbe947e) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Validate caller options on the `convertWithContext` seam.

  `SlackMarkConverter.convertWithContext()` forces `overflow: "degrade"` before handing options
  down, which hid an invalid caller value from `resolveConfig` entirely. An invalid `overflow`
  was therefore silently discarded on that one seam, while `convert()`,
  `convertToMessages()` and the `createNodeConverter()` factory all correctly threw
  `ConfigurationError`. It is the seam `slackmark-node` uses for every conversion, so a typo in
  its per-call `overflow` went unnoticed.

  Caller options are now validated before the override is applied. No output changes for any
  valid input; the standards call for programmer errors to fail fast, and three of four sibling
  surfaces already did.

- [#85](https://github.com/SirajChokshi/slackmark/pull/85) [`f5e7161`](https://github.com/SirajChokshi/slackmark/commit/f5e71612dea87809ef4da88f4fbaf3db143e7117) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep structured render failures intact across package entries.

  `slackmark-node` bundles each entry without code splitting, so `slackmark-node/renderers`
  and `slackmark-node/puppeteer` carried separate copies of `NodeRenderError`. Because a
  renderer always observes errors thrown by a runtime from the other entry, the `instanceof`
  check in `KatexRenderer` and `MermaidRenderer` never matched: a backpressure rejection
  arrived at the caller as a bare `render_failed` with `stage: "render"` and
  `retryable: false`, discarding both the real stage and the fact that a retry would help.

  `NodeRenderError` now carries a registry-keyed brand and `isNodeRenderError()` is exported
  from all three entries. `isOperationError()` and `isConfigurationError()` are likewise now
  exported from `slackmark/slack` and `slackmark/renderers`, which throw them but previously
  offered no way to identify them.

- [#95](https://github.com/SirajChokshi/slackmark/pull/95) [`220dd90`](https://github.com/SirajChokshi/slackmark/commit/220dd90f465f356f422f348d84b31926ce4d89ca) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Never emit a table cell whose `text` is empty.

  A blank cell in a markdown table — or a cell GFM pads into a ragged row — produced
  `{"type":"raw_text","text":""}`. Slack's published `data_table` schema declares
  `"text": {"type": "string", "minLength": 1}` on both `raw_text` and `raw_number`, so such a
  payload should be rejected with `invalid_blocks`, and a rejected message is total failure
  rather than degradation. Blank cells are ordinary markdown and there was no workaround.

  Blank cells are now padded to a single space, matching how section text already guards
  itself, and the substitution is recorded as one degradation per table naming how many cells
  were padded. `validateBlocks` also learned to reject empty cell text, so the gap cannot
  reopen silently — it previously accepted the invalid shape, and a test pinned it.

  The `data_table` caption limit, which was an inline `150`, is now the named
  `DATA_TABLE_CAPTION_MAX_CHARS`.

- [#90](https://github.com/SirajChokshi/slackmark/pull/90) [`a09dacf`](https://github.com/SirajChokshi/slackmark/commit/a09dacf588a52d1313098e4c27ffe219a28d7d7d) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Flag images dropped from inside a link.

  A Slack rich text link element carries plain text, not child elements, so an image nested
  in a link — `[![badge](badge.png)](href)`, the README badge idiom — cannot be represented
  and is not hoisted either. Only the alt text survived, and nothing said so: the URL
  disappeared from both `blocks` and `text` with an empty `degradations` array.

  The omission is now recorded as an `image → text` degradation naming the lost URL. A new
  fuzz invariant asserts that an image URL either reaches the output or is accounted for by
  a degradation, in every position an image can appear.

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
