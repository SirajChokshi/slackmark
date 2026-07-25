# SlackMark suite linting & house-rule enforcement

Toolchain (July 2026): **TypeScript 7.0.2**, **oxlint 1.74.0** (+ **oxlint-tsgolint 0.25.0**, type-aware), **oxfmt 0.59.0**. No ESLint/Prettier/Biome.

This maps every rule for `slackmark` and `react-blockkit` from
[`.cursor/skills/code-standards/SKILL.md`](../.cursor/skills/code-standards/SKILL.md)
to its enforcement mechanism.

## Mapping table

| House rule | Mechanism | Details |
| --- | --- | --- |
| Interfaces at seams; consumers depend on interfaces | Manual review + architecture | Types exported from `src/index.ts`; no oxlint rule encodes “interface vs class” |
| Constructor DI only; no singletons / service locators / module mutable state | Manual review + TS | `erasableSyntaxOnly` + `typescript/parameter-properties` (oxlint) ban param properties; composition root is `createConverter` |
| Explicit fields; assign all in ctor (no param properties) | **oxlint** + **tsc** | `typescript/parameter-properties`; `erasableSyntaxOnly: true` |
| No `enum` / value namespaces / `import =` | **tsc** | `erasableSyntaxOnly: true` |
| Per-call state in `ConversionContext` | Manual review | Converter fields are `readonly` collaborators only |
| Config via `ConvertOptions` / capabilities only | **oxlint** (core) | `no-restricted-globals` (`process`); `import/no-nodejs-modules`; `types: []` |
| Capability flags in one place | Manual review | `capabilities/capabilities.ts` |
| Every fallback emits `Degradation` | Tests | Fallback tests assert degradations; silent drop is a bug |
| No `console.*` in library | **oxlint** | `no-console: error` |
| Layered imports (blocks→…→index) | **Compensating script** | `pnpm check:layers` → `scripts/check-layers.mjs` (oxlint has no boundaries plugin) |
| No circular imports | **oxlint** | `import/no-cycle` |
| No default exports | **oxlint** | `import/no-default-export` (off for vitest/tsdown configs) |
| `import type` / verbatim imports | **tsc** + **oxlint** | `verbatimModuleSyntax`; `typescript/consistent-type-imports` |
| Core portable (no Node builtins / Buffer / process) | **tsc** + **oxlint** | `types: []`, `lib: ["es2023"]`; `import/no-nodejs-modules`; `no-restricted-globals`; `no-restricted-imports` `node:*` |
| Network I/O only via injected interfaces | Manual review | Core has no `fetch` calls |
| Deterministic conversion | Manual review + tests | No clocks/random in src |
| String build: array+join / careful `+=` | Manual review | No dedicated oxlint rule |
| Shape-stable object creation | Manual review + TS | `exactOptionalPropertyTypes`; ctor field init pattern |
| Module-scope regexes; ReDoS-safe patterns | Partial **oxlint** + manual review | oxlint has `no-invalid-regexp` / related eslint rules but **no** `regexp/no-super-linear-backtracking`, so backtracking depth is **unenforced (manual review)**; `recheck` is not part of `pnpm verify` |
| Dispatch tables / Map lookup | Manual review | |
| Budget O(1) | Manual review + budget tests | |
| Exhaustive `switch` + `assertNever` | **oxlint type-aware** | `typescript/switch-exhaustiveness-check` |
| No `any` | **oxlint** | `typescript/no-explicit-any` (+ correctness category) |
| Explicit types on exports | **tsc** | `isolatedDeclarations: true` |
| Named constants for Slack limits | Manual review | `src/constants.ts` |
| `convert()` total; `ConfigurationError` at composition root | Tests + code | Fuzz suite; `errors.ts` |
| No Result library | Manual review | Local discriminated unions |
| Tests: hand-written fakes; no `vi.mock` | **oxlint** + **script** | `vitest/no-restricted-vi-methods`; `pnpm check:no-vi-mock` |
| Fakes shape-complete | Manual review + TS | No `as unknown as` partials in tests |
| JSDoc on public API | **Partial / manual** | oxlint jsdoc plugin has `require-param` / `require-returns` etc. but **no** `require-jsdoc` (verified against oxlint 1.74 rules). Public API is documented in source + README; full require-jsdoc is **unenforced (manual review)** |
| `prefer-readonly` / member accessibility | **oxlint** | `typescript/prefer-readonly`; `typescript/explicit-member-accessibility` |
| No floating promises | **oxlint type-aware** | `typescript/no-floating-promises` |
| Formatting | **oxfmt** | `pnpm format` / `format:check` |
| Categories correctness/suspicious/pedantic | **oxlint** | categories in `.oxlintrc.json` |

## Why a layer script (not dependency-cruiser)

`eslint-plugin-boundaries` has no oxlint equivalent. **dependency-cruiser** still tracks the TS 6 compiler API era; with TS 7 pinned we avoid that dependency. A ~100-line deterministic walker (`scripts/check-layers.mjs`) encodes the same layer order, runs in `pnpm verify`, and needs no TS API.

## TypeScript pin note

`typescript@7.0.2` (native) is the repo pin. `@typescript/native-preview` remains a root devDependency so `tsgo` is available if needed; primary `tsc` is TS 7. **oxlint `--type-aware`** uses `oxlint-tsgolint` (requires TS 7).

**Build note:** `packages/core` bundles with `tsdown` (`dts: false`) and emits declarations via `tsc -p tsconfig.build.json` (`emitDeclarationOnly`). tsdown’s isolatedDeclarations dts path bundles/hashes `.d.ts` into a different file tree than the `tsc` emit, so the separate `tsc` step keeps the pack list stable.

## Scripts

| Script | Command |
| --- | --- |
| `pnpm typecheck` | `tsc --noEmit` (packages) |
| `pnpm lint` | `oxlint --type-aware .` |
| `pnpm format` / `format:check` | `oxfmt` / `oxfmt --check` |
| `pnpm check:layers` | import layer walker |
| `pnpm check:no-vi-mock` | ban `vi.mock` family |
| `pnpm verify` | all of the above + `pnpm test` |
