# Complexity report — flattening pass (2026-07-20)

Behavior-preserving audit of `slackmark` (`packages/core`), `react-blockkit`
(`packages/react-renderer`), and `scripts/` against the "abstraction must earn
its keep" rule. Every finding is listed as
**flattened** (removed/merged in this PR), **kept** (with the fake or second
implementation that justifies it), or **deferred** (public API — reported instead of
removed, per the audit rules).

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
| Test fakes + `helpers/web-encoding.ts` | Shape-complete, each exercised; no over-abstracted builders found |
| `test/converter-compatibility.ts` | Compile-time gate that core `Block[]` stays assignable to react `BlockKitInput` |

## Deferred (public API — report, don't remove)

| Surface | Observation |
| --- | --- |
| `BudgetLedger.tryReserveBlocks/-TableChars/-DataTableChars/-MarkdownChars/-Chart/-TotalChars`, `remainingBlocks()` | Zero callers anywhere in the monorepo (all reservation goes through `tryReserveClaim`); the per-type methods duplicate `tryReserveClaim`'s cap logic (drift hazard). Candidate for removal in a deliberate breaking pass. |
| `ConversionContext.withPath` / `withPrecedingHeading` | Zero internal callers; plausible custom-adapter conveniences. |
| `MermaidChartParser.diagramType` | Never read; parsers are selected by named dep, not dispatched. |
| `MermaidPieAst.showData`, `MermaidXyChartAst.yMin`/`yMax` | Parsed and exposed but never consumed by chart building (asserted only in parser tests). |
| `OverflowModes` / `ConversionStrategies` value aliases (core `index.ts`) | Never used internally; `OverflowMode`/`ConversionStrategy` are already exported as values. |
| react `TextProps.maxLength` / `path`; `path` on `ImageElement` | Accepted and ignored; kept for uniform element API. (#6 made the interactive elements — `ButtonElement`, `ChoiceGroup`, `SelectElement`, `OverflowElement`, `InputElement` — consume `path` in their validation guards, so they are no longer in this list.) |
| Core DI classes exported but untested as exports (`AdapterRegistry`, `MessageAssembler`, `DeterministicPlainTextRenderer`, `RemarkMarkdownParser`, `SlackMarkConverter`, …) | Documented DI/composition surface; exercised indirectly through `createConverter`. |
