---
name: code-standards
description: Strict coding standards for the gfm-to-slack monorepo — OOP/DI architecture, config-driven behavior, degradation flagging, module boundaries, portability, and performance rules. Use whenever writing, reviewing, or refactoring TypeScript in this repository (packages/core or any sibling package), adding adapters or renderers, or changing configuration surfaces.
---

# gfm-to-slack Code Standards

Non-negotiable rules for all TypeScript in this monorepo. When a rule conflicts with expedience, the rule wins; if a rule must bend, say so explicitly in the PR description.

## Architecture: OOP + dependency injection

- Every seam is a TypeScript `interface` (`NodeAdapter`, `ImageRenderer`, `SlackUploader`, `BudgetLedger`, `MarkdownParser`, `DegradationCollector`, …). Consumers depend on interfaces, never concrete classes.
- Concrete classes take **all** collaborators via constructor parameters. Banned: singletons, service locators, module-level mutable state, static mutable members, reaching into globals.
- Exactly one composition root wires defaults: `createConverter()`. Nothing else constructs the object graph.
- Converters are stateless and concurrency-safe: per-conversion state (budgets, warnings, footnote maps, resolved config) lives in a `ConversionContext` created per `convert()` call and passed explicitly. No instance field may change after construction — enforce with `readonly`.
- OOP is for behavior/strategies only. Data (AST nodes, blocks, options, results) stays plain, immutable (`readonly` properties, `ReadonlyArray`), and class-free.
- **Abstraction must earn its keep (anti-indirection rule):** an interface exists only for a seam that tests fake or that has (or imminently has) more than one implementation. A single-implementation, never-faked interface, a one-method stateless class, or a pass-through wrapper is indirection debt — flatten it to a function or inline it. When adding a layer, be able to name the second caller or the fake that justifies it.
- **Class declaration standard (`erasableSyntaxOnly`)**: parameter properties (`constructor(private readonly x: Foo)`), `enum`, value-bearing `namespace`, and `import =` are banned — Node's native type-stripping cannot erase them. Classes declare every field explicitly with its type and assign **all** fields in the constructor, in declaration order, unconditionally (also keeps one hidden class per type — see Performance). Collaborators arrive positionally (1–2) or as a single `readonly XxxDeps` interface (3+); optional collaborators get defaults in the composition root, never inside the class. Enum-like sets use `as const` objects with a derived union type; presets are checked with `as const satisfies Record<Name, Shape>`.

## Config-driven behavior

- All behavioral variation flows through one typed options surface (`ConvertOptions`), resolved **once** at the composition root into an immutable `ResolvedConfig`. Adapters read it from the context parameter; they never import config values from modules.
- Capability flags (`dataVisualization`, `markdownBlock`, `tableBlock`, …) are declared in exactly one place (`capabilities.ts`) with dated presets derived from a single changelog table. Adding a flag = one file change plus adapters consuming it.
- No ad-hoc booleans threaded through function signatures; extend the config type instead.
- Core never reads `process.env`, CLI args, or any ambient environment. Configuration enters through the API only.

## Flag everything (degradations)

- Any fallback, truncation, omission, or substitution MUST emit a structured `Degradation` record (`{ nodeType, from, to, reason, path }`) through the injected `DegradationCollector`. Silent degradation is a bug, even for "obviously fine" cases.
- Tests for every fallback rung assert both the output **and** the emitted degradation.
- Never `console.*` in library code. The collector is the only reporting channel.

## Module organization

- Layered imports, one direction only:
  `blocks/types` → `capabilities` → `budget` → `adapters/*` → `registry` → `assemble` → `converter` → `index`.
  A lower layer never imports a higher one. No circular imports — enforced by tooling (oxlint import rules + the layer check named in `docs/linting.md`), not convention.
- One adapter per file; file name matches the class (`table-adapter.ts` → `TableAdapter`).
- The public API is exactly what `src/index.ts` exports. Deep imports (`gfm-to-slack/dist/...`) are unsupported; don't design for them.
- Type-only modules must not import implementations. Use `import type` everywhere it applies (`verbatimModuleSyntax` enforces this).
- `packages/core` stays universal; anything runtime-specific (puppeteer, fs, child_process) belongs in a sibling package.

## Portability (universal JS)

- Banned in core: Node built-ins (`node:*`), `Buffer` (use `Uint8Array`), `process`, `__dirname`, npm packages with native/Node-only code. Doubly enforced: `types: []` + `lib: ["es2023"]` in core tsconfig (Node globals are *type errors*, not just lint errors) and oxlint restricted-import/global rules (see `docs/linting.md`).
- Network I/O only via injected interfaces implemented with `fetch`. Core itself performs no I/O.
- Determinism: identical input + config produce byte-identical output. No clocks, randomness, or locale-dependent formatting in conversion logic.

## Performance

- Single pass over the mdast tree. Never re-parse or re-serialize to inspect something a visitor already saw.
- Build final strings once: accumulate parts in an array and `join("")` (preferred for unbounded content), or append with `+=` — engines rope-ify concatenation so `+=` is not O(n²) anymore, but never read (regex/`indexOf`/slice) a string you are still appending to, and never rebuild a string per iteration.
- Shape stability (hidden classes): objects of one logical kind are always created with the same fields in the same order — constructors initialize every declared field; block factories always set the same keys. Never `delete` a property or add properties after construction. Model "sometimes absent but shape-stable" fields as `T | undefined`, set explicitly.
- Compile regexes once at module scope (`const RE = /.../`); never construct regexes or closures inside per-node hot paths when avoidable.
- ReDoS discipline (user markdown is attacker-controlled; on Workers a catastrophic regex kills the request): no nested quantifiers over overlapping alternatives, bounded quantifiers on attacker-lengthened runs, anchor where possible. oxlint regexp rules always on; recheck in CI for depth.
- Dispatch by lookup (`Map`/object keyed on `node.type`), not cascading `if` chains, in per-node code.
- Budget checks are O(1) running totals, not recounts.
- Otherwise: clarity first, measure before micro-optimizing, and note any deliberate optimization with a comment explaining the why.

## Clarity

- Exhaustive `switch` over discriminated unions with an `assertNever(x: never)` default arm — adding a node type must fail compilation everywhere it matters.
- `any` is banned (lint-enforced). Escape hatches use `unknown` + typed guard functions.
- Naming: role suffixes (`…Adapter`, `…Parser`, `…Ledger`, `…Collector`); no `I`-prefix on interfaces — the interface owns the clean name (`BudgetLedger`), implementations get descriptive prefixes (`StandardBudgetLedger`).
- No default exports. Named exports only (lint-enforced; see `docs/linting.md`).
- Every exported symbol carries explicit type annotations (return types included) — required by `isolatedDeclarations`, which also unlocks checker-free parallel `.d.ts` emit. Inference is for locals, not the public API.
- Comments explain intent, constraints, and spec references (link the mapping-matrix or Slack docs limit that motivates a magic number). Never narrate what code does.
- Every Slack limit appears as a named constant with a doc link (`const HEADER_MAX_CHARS = 150; // docs.slack.dev/.../header-block`), in one constants module — never inline magic numbers.

## Errors

- User markdown can NEVER cause a throw — `convert()` is a total function returning a plain JSON-serializable `ConversionResult` (`blocks` + `text` + `degradations`). The fuzz suite enforces this.
- Programmer errors (invalid config, missing uploader for a bytes renderer) throw `ConfigurationError extends Error` (with `name` set and `cause` where applicable) at the composition root, fail-fast, with a message saying how to fix it.
- No Result/Either library (neverthrow/ts-results/Effect — decided against, 2026-07). Internal fallibility uses small local discriminated unions (`{ ok: true, … } | { ok: false, reason }`), exhaustively switched.

## Testing

- Tests inject hand-written fakes through constructors. `vi.mock` and module mocking are banned (enforced in lint/CI; see `docs/linting.md`) — if you need them, the design is wrong; fix the seam.
- Fakes are shape-complete: they implement the entire seam interface, never a cast partial (`as unknown as X` in tests is a design smell).
- Every adapter: unit tests per candidate rung (native path, each fallback, each capability-off state, each budget-exhausted state).
- Invariant fuzz suite: hostile/random markdown never throws, never exceeds 50 blocks/message, always passes `validateBlocks`, always yields non-empty text fallback.
- Snapshot tests only for the kitchen-sink document; everywhere else assert specific shapes so failures read clearly.

## Toolchain (July 2026)

- **Formatter: oxfmt. Linter: oxlint (type-aware mode). ESLint, Prettier, and Biome are banned** (user directive, 2026-07-20). The complete house-rule → enforcement mapping lives in `docs/linting.md` — every rule in this skill maps to an oxlint rule, a compiler flag, or a named compensating check; no silent gaps.
- TypeScript `^7.0` (native). oxlint's type-aware mode (tsgolint) requires TS 7; nothing in the chain needs the TS 6 compiler API — if a tool ever does (api-extractor, dependency-cruiser), use the documented `@typescript/typescript6` alias split rather than downgrading.
- tsconfig: `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, `isolatedModules`, `isolatedDeclarations`, `erasableSyntaxOnly`, `module: nodenext`, `target/lib: es2023`, `types: []`, `noEmit` (bundler emits). Tests may add `types: ["node"]` outside `src/`. No `paths`/`baseUrl` — use `package.json#imports` if aliases are ever needed.
- Hygiene in CI: knip (dead exports/files/deps), `tsc --noEmit` (validates what isolated declaration emitters trust), recheck (ReDoS depth), layer check per `docs/linting.md`.

## PR checklist

- [ ] New seams are interfaces; all collaborators constructor-injected
- [ ] Behavior toggles live in `ConvertOptions`/capabilities, not scattered booleans
- [ ] Every fallback emits a `Degradation` and has a test per rung
- [ ] No Node built-ins / `Buffer` / `process` in `packages/core`
- [ ] No new magic numbers — named constants with doc links
- [ ] Import layering respected; no circular deps; no default exports
- [ ] Fuzz + validator suites pass
