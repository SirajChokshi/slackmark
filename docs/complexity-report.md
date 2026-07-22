# Complexity report — flattening pass (2026-07-20)

Behavior-preserving audit of `slackmark` (`packages/core`), `react-blockkit`
(`packages/react-renderer`), and `scripts/` against the "abstraction must earn
its keep" rule. Every finding is listed as
**flattened** (removed/merged in this PR), **kept** (with the fake or second
implementation that justifies it), or **deferred** (public API — reported instead of
removed, per the original audit rules). The 0.3.0 API-slim follow-up resolves
every deferred row below.

The kitchen-sink snapshot is byte-identical before and after; all 129 tests pass
unmodified (the count includes the renderer-hardening suites added by #6).

After #6 (renderer hardening) squash-merged to main, the three react findings were
re-applied on top of the merged hardening code and re-validated against it: all
three still hold. Their LOC deltas shrank versus the first audit because #6 had
already narrowed the container child dispatch to the 11 legal child types and
reshaped the guard components this pass merges. No finding became
"no longer flattenable".

## Before / after totals

"Before" is `main` after #6/#5 merged (`1c8a7cd`). Exported symbols are counted as
named exports (values and types, including re-exports) in the listed entry modules.

| Metric | Before | After | Delta |
| --- | --- | --- | --- |
| core `src/` files | 45 | 45 | 0 |
| core `src/` LOC | 5 879 | 5 806 | −73 |
| core exported symbols (`index` / `renderers` / `slack`) | 77 / 14 / 13 | 77 / 14 / 13 | 0 |
| react `src/` files | 24 | 24 | 0 |
| react `src/` LOC | 6 907 | 6 783 | −124 |
| react exported symbols (`index` + `export type *` from `types.ts`) | 80 + 74 | 80 + 74 | 0 |
| refactor diff (src only, tests untouched) | — | — | +294 / −491 |

## Flattened

| # | Finding | Kind | Where | LOC delta |
| --- | --- | --- | --- | --- |
| 1 | `SlackMarkConverterDeps.adapters` — required field passed by `createConverter`, never stored or read | dead plumbing | core `converter/` | −6 |
| 2 | `tryClaim()` — one-line delegate to `ctx.budget.tryReserveClaim` | pass-through fn | core `registry/` | −4 |
| 3 | `splitMessages` `overflow` param + `overflow !== split` truncation branch — private method only ever called under `overflow === split` | unreachable code | core `assemble/` | −15 |
| 4 | Hoisted-image → `image` block loop copied verbatim in paragraph/heading/list adapters → `hoistedImageBlock()` in `adapters/inline.ts`; local `HoistedImage` type in list-adapter replaced by the shared exported one | duplicated helper ×3 | core `adapters/` | −24 |
| 5 | Section 3000-char clamp+degradation duplicated in paragraph and html-block adapters → shared `clampSectionText()` (converter keeps its collector-based variant: no `ConversionContext` exists on that path) | duplicated helper ×2 | core `adapters/` | −26 |
| 6 | `rich_text_preformatted` block literal duplicated in code-fence, math, mermaid, and table-ASCII fallbacks → `preformattedRichText()` factory (also makes the `language` field shape-stable) | duplicated factory ×4 | core `adapters/` | −30 |
| 7 | `collectListItemPhrasing` returned `childLists` its only caller ignored | dead return value | core `adapters/list-adapter.ts` | −6 |
| 8 | `BudgetClaim` re-exported through `node-adapter.ts` purely so `index.ts` could import three names from one file | pass-through re-export | core `adapters/` | −2 |
| 9 | `ResolveConfigInput` — single-use options interface for an internal 2-arg function → positional params | 1:1 wrapper type | core `converter/resolve-config.ts` | −6 |
| 10 | `AdvancedFrame` — byte-identical copy of `BasicBlocks`' `Frame` | duplicated component | react `blocks/` | −24 |
| 11 | `ContainerChild` reimplemented block dispatch (11 legal-child cases after #6 narrowed the set; existed only because `AdvancedBlocks` → `Block.tsx` would be an import cycle); Container now lives next to the dispatch in `Block.tsx` and legal children re-enter `RuntimeBlock` directly. The `CONTAINER_CHILD_TYPES` guard and the illegal/unknown-child fallback from #6 are preserved verbatim | duplicated dispatch | react `Block.tsx` | −56 |
| 12 | `ContainerHeader` — one-call-site wrapper around a div the collapsible branch already inlined as `<summary>` | 1-site component | react `Block.tsx` | −11 |
| 13 | `chartPlot` / `chartBar` styles — zero consumers (Cartesian charts render as SVG, pie as a conic-gradient; the unknown-chart-type fallback from #6 uses the shared `unhandled` style) | dead styles | react `styles.ts` | −15 |
| 14 | `KnownInlineElement` / `KnownRichContainer` — single-call-site components whose callers only performed the runtime type guard; guard early-return narrows identically inside the component (the `preformattedChild` fallback from #6 is a distinct path, untouched) | 1-site guard wrappers | react `text/RichText.tsx` | −18 |

## Kept (abstraction earns its keep)

| Abstraction | Justification |
| --- | --- |
| `ImageRenderer` | Faked (`test/fakes/fake-image-renderer.ts`); 4 hosted implementations (Kroki, mermaid.ink, CodeCogs, QuickChart) |
| `SlackUploader` | Faked (`test/fakes/fake-uploader.ts`); real impl `FetchSlackUploader` |
| `SlackFetch` / `SlackUploadSleep` / `SlackUploadClock` | Faked throughout `fetch-slack-uploader.test.ts` (deterministic network/clock/sleep) |
| `DegradationCollector` | Protected seam; also has real second use: throwaway probe collectors in mermaid/table `plan()` |
| `BudgetLedger` (`tryReserveClaim`/`snapshot`/`restore`) | Protected seam; snapshot/restore backtracking is load-bearing in the registry |
| `MarkdownParser`, `PlainTextRenderer` | Public injection points on `CreateConverterOptions` (`parser`, `plainText`) |
| `MermaidChartParser` | Two implementations (pie, xychart-beta) |
| `NodeAdapter` / `Candidate` registry | The fallback-chain architecture — the product's core design |
| `ConversionContext.withDegradations` | Used for plan-time probe contexts (mermaid, table) |
| `capabilitiesAllow()` (registry) | Named predicate with a real loop, not a delegate |
| `renderers.ts`, `slack.ts` | Not pass-through modules — subpath entry points declared in `package.json#exports` |
| `assertNever` duplicated per package | Packages publish independently; a shared package for 5 lines would be worse |
| react `Frame` | Multi-site shared wrapper (now the only frame) |
| react `TableView` | Two call sites (`table`, `data_table`) |
| react `CartesianChart` / `PieChart` / `MarkdownTokenView` / `TokenView` | Real rendering boundaries; `TokenView` is recursive |
| Core DI classes (`AdapterRegistry`, `MessageAssembler`, `DeterministicPlainTextRenderer`, `RemarkMarkdownParser`, `SlackMarkConverter`, …) | Intentional documented composition surface; exercised indirectly through `createConverter` and retained as library API. |
| Test fakes + `helpers/web-encoding.ts` | Shape-complete, each exercised; no over-abstracted builders found |
| `test/converter-compatibility.ts` | Compile-time gate that core `Block[]` stays assignable to react `BlockKitInput` |

## Resolved deferred public API (0.3.0)

Each candidate was searched again across source, tests, scripts, the demo, and
documentation before removal.

| Surface | Resolution | Removal commit |
| --- | --- | --- |
| `BudgetLedger.tryReserveBlocks/-TableChars/-DataTableChars/-MarkdownChars/-Chart/-TotalChars`, `remainingBlocks()` | Removed. `tryReserveClaim` is the single atomic reservation API; remaining blocks are `maxBlocks - snapshot().blocks`. | `12b47fd` |
| `ConversionContext.withPath` / `withPrecedingHeading` | Removed; zero callers and no documented custom-adapter usage. Construct a context with changed deps when needed. | `7c5ead6` |
| `MermaidChartParser.diagramType` | Removed; dispatch uses the parsed AST's `kind`. | `7c5ead6` |
| `MermaidPieAst.showData`, `MermaidXyChartAst.yMin`/`yMax` | Removed; chart generation never consumed the parsed fields. | `7c5ead6` |
| `OverflowModes` / `ConversionStrategies` | Removed; use the already-exported `OverflowMode` / `ConversionStrategy` values. | `7c5ead6` |
| react `TextProps.maxLength` / `path`; `ImageElementProps.path` | Removed; all were accepted and ignored. Strict validator functions retain explicit path arguments. | `7c5ead6` |
| react `ButtonElement`, `ChoiceGroup`, `OverflowElement`, and `SelectElement` `path` props | Re-audited after render-path validation was removed on `main`; now ignored, so removed in the same breaking pass. | `7c5ead6` |
| Core DI classes | Reclassified as intentional public API and retained; they are the documented composition surface behind `createConverter`. | — |

Export counts changed from core `77 / 14 / 13` (`index` / `renderers` /
`slack`) to `75 / 14 / 13`. React stayed at `80 + 74` (`index` plus
`export type *` from `types.ts`).

## Knip audit (0.3.0)

Commit `27ec097` adds a pnpm-workspace-aware root config. Package exports are
discovered from each manifest; tests, root scripts, and Waku page entries are
explicit roots. The full entry-export audit produced these triage totals:

- **Keep — 141 findings:** 140 deliberate package/framework entry exports plus
  `@typescript/native-preview`, retained for the documented `tsgo` toolchain.
- **Remove from export surface — 21 findings:** the two deprecated value
  aliases, 18 internal-only exports, and the duplicate local
  `CapabilityFlagsPartial` declaration.
- **Delete — 7 findings:** unused `BlockType` plus six unused dependencies
  (`mdast-util-from-markdown`, `mdast-util-gfm`, `micromark-extension-gfm`,
  `unist-util-visit`, core's `@slack/types`, and `@types/unist`).

No files were dead once package exports, test globs, scripts, and demo entries
were modeled.
