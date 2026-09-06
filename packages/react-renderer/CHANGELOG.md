# react-blockkit

## 0.6.0

### Minor Changes

- [#208](https://github.com/SirajChokshi/slackmark/pull/208) [`70381ae`](https://github.com/SirajChokshi/slackmark/commit/70381ae0290931a7794f16bfd279f8eb4bf019d1) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove public `tokens` keys `codeSurface`, `focus`, `space6`, and `textFaint`. That shrinks the published type surface, so this is a minor (0.5 → 0.6): caret `^0.5.x` would otherwise auto-install a break.

### Patch Changes

- [#215](https://github.com/SirajChokshi/slackmark/pull/215) [`dc3ad9f`](https://github.com/SirajChokshi/slackmark/commit/dc3ad9f062366acdd0c272bc0d6df88a6467c31c) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match the Block Kit Builder's measured control and content chrome. Buttons gain the 28px/13px-bold geometry with a 56px floor; selects, pickers, and text inputs get Builder pill and field geometry (leading mail/link icons, grouped date+time buttons, no required asterisk); alerts use the sampled per-level palette with the Slack-mark default glyph; cards render at 340px with carousel scroll pagers; markdown switches to document flow with task-list checkboxes and shared code panels (language label plus copy button, also used by `rich_text_preformatted` with a language); tables draw a rounded outer frame with internal dividers; broadcast mentions highlight and color swatches trail their value; section fields form a gapless two-column grid.

- [#214](https://github.com/SirajChokshi/slackmark/pull/214) [`7c29018`](https://github.com/SirajChokshi/slackmark/commit/7c29018d9da8f6a716633924a325b583e7e1f3a0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Load Lato and Roboto Mono from a CORS-safe font host so Slack-Lato actually paints in isolated previews, fill section field columns (`1fr 1fr` plus the measured 16px/8px gaps), use the faint outline token for dividers, and map homepage card `slack_icon` names `receipt` and `computer`.

- [#211](https://github.com/SirajChokshi/slackmark/pull/211) [`6d9a0d3`](https://github.com/SirajChokshi/slackmark/commit/6d9a0d3ba1ee3f1004afe3aca1b7f1e8dda2d5ec) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Treat `number_input` `is_decimal_allowed` as decimal (`step="any"`) only when the value is boolean `true`. Truthy non-booleans such as `"true"`, `"false"`, or `1` now use integer step like `false`.

## 0.5.2

### Patch Changes

- [#176](https://github.com/SirajChokshi/slackmark/pull/176) [`f25c075`](https://github.com/SirajChokshi/slackmark/commit/f25c0759f31b2b855e2836d994662a68461a397e) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop canonical Markdown parsing above a shared 64-marker blockquote/list
  structure budget and render exact source as inert text before pathological
  container work.

- [#154](https://github.com/SirajChokshi/slackmark/pull/154) [`15377e6`](https://github.com/SirajChokshi/slackmark/commit/15377e606c4c0f1646862d39ac19004fc754f785) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Associate input block labels, including safe names for blank labels, with their rendered controls.
  Keep malformed and image-shaped future payloads accessibly named without inventing image content.

- [#146](https://github.com/SirajChokshi/slackmark/pull/146) [`e705178`](https://github.com/SirajChokshi/slackmark/commit/e705178d4347e40371b45e15f39e250ef4568f41) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render markdown blocks with the canonical CommonMark and GFM parser, including
  correct delimiter flanking, nested links and formatting, code spans, tables,
  and Markdown escapes.

- [#159](https://github.com/SirajChokshi/slackmark/pull/159) [`195aa35`](https://github.com/SirajChokshi/slackmark/commit/195aa3567a9e0df81625b560f5024d11354daeda) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove unusable declaration maps from the published tarball. The package does
  not ship their referenced TypeScript sources, so consumers could not resolve
  them.

- [#169](https://github.com/SirajChokshi/slackmark/pull/169) [`ba57b5b`](https://github.com/SirajChokshi/slackmark/commit/ba57b5b83a6abb2e9de15bd3a405d11d8644145f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve Block Kit component state across hydration and sibling reordering, including payloads with duplicate or empty block IDs.

- [#167](https://github.com/SirajChokshi/slackmark/pull/167) [`097a95f`](https://github.com/SirajChokshi/slackmark/commit/097a95fc6b4d19d135b8769ee739a3e8c47a157d) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Strictly validate Slack picker dates, times, timestamps, and timezones; reconcile viewer-local datetime defaults after cross-timezone hydration; and expose accessible picker labels.

- [#171](https://github.com/SirajChokshi/slackmark/pull/171) [`3c2f544`](https://github.com/SirajChokshi/slackmark/commit/3c2f544eb67a5116bd79c780740de9982368e131) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Treat prototype-colliding discriminator and icon names as visible fallbacks, and prevent malformed interactive callback or accessibility fields from reaching React or action handlers.

- [#166](https://github.com/SirajChokshi/slackmark/pull/166) [`492c7b5`](https://github.com/SirajChokshi/slackmark/commit/492c7b576e291afdf27a85e04e1c26384448cdcd) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Preserve entity identifiers when fallback labels are empty, apply shortcode
  boundaries consistently across Unicode word and emoji graphemes, and keep
  malformed entity candidate scans linear.

- [#157](https://github.com/SirajChokshi/slackmark/pull/157) [`6fc7912`](https://github.com/SirajChokshi/slackmark/commit/6fc7912dd4293c22fc8329f6b4b070de60896f31) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Render malformed rich-text inline and container fields as visible inert fallbacks instead of throwing or emitting invalid DOM attributes.

- [#162](https://github.com/SirajChokshi/slackmark/pull/162) [`ee9defa`](https://github.com/SirajChokshi/slackmark/commit/ee9defaeebc74c62aa7178ae0bc3dea664a80a50) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Give rendered Markdown task checkboxes accessible names derived from their task labels.

- [#165](https://github.com/SirajChokshi/slackmark/pull/165) [`3c7f8e4`](https://github.com/SirajChokshi/slackmark/commit/3c7f8e405018899b414357c201466bde42988cd1) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Keep character-reference-encoded Markdown link openers literal, including after
  a leading BOM, without suppressing later valid autolinks.

- [#160](https://github.com/SirajChokshi/slackmark/pull/160) [`119de8c`](https://github.com/SirajChokshi/slackmark/commit/119de8c4fc802c13dccc0222eeb23b8d3ba52b57) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Prevent an unreleased packaging regression when removing duplicate parser installs: bundled Markdown dependencies keep their required license notices in the tarball without returning to the production dependency graph.

- [#156](https://github.com/SirajChokshi/slackmark/pull/156) [`c1dc8cc`](https://github.com/SirajChokshi/slackmark/commit/c1dc8cc91f98f66ab74b88cad77cd170256c1d89) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject unsafe and control-bearing image sources across Block Kit image and video
  surfaces, and apply the same URL hygiene to rendered links.

## 0.5.1

### Patch Changes

- [#107](https://github.com/SirajChokshi/slackmark/pull/107) [`d6a29ac`](https://github.com/SirajChokshi/slackmark/commit/d6a29ac1ee74812e7f9debcb4ad47ed1ffe35fea) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Add a type-only package export for `react-blockkit/styles.css` so documented side-effect imports pass `noUncheckedSideEffectImports` under NodeNext and Bundler resolution.

- [#112](https://github.com/SirajChokshi/slackmark/pull/112) [`a6d45da`](https://github.com/SirajChokshi/slackmark/commit/a6d45da80d03a39776c6d95302e03e8fce7323f7) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Omit malformed number input bounds before rendering React DOM attributes.

- [#120](https://github.com/SirajChokshi/slackmark/pull/120) [`bfc7e3e`](https://github.com/SirajChokshi/slackmark/commit/bfc7e3e2bf43fa2370bff085b660f5eb8737e734) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Prevent malformed input values from rendering stringified junk and validate documented input bounds.

- [#106](https://github.com/SirajChokshi/slackmark/pull/106) [`9e72b35`](https://github.com/SirajChokshi/slackmark/commit/9e72b35558960f3f0ca67b29fbb7228e68ac6fbc) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Ignore malformed plain-text input length fields instead of forwarding them to React DOM controls.

## 0.5.0

### Minor Changes

- [#102](https://github.com/SirajChokshi/slackmark/pull/102) [`81891bc`](https://github.com/SirajChokshi/slackmark/commit/81891bc4445b3e60976a4840834f32b6bfe95790) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Brand `BlockKitInvariantError` and export `isBlockKitInvariantError()`.

  The package ships ESM and CJS builds, each with its own copy of the class, so
  `instanceof BlockKitInvariantError` is `false` when an error crosses that boundary.
  The class prototype now carries a `Symbol.for("slackmark.error.blockKitInvariant")`
  brand, and `isBlockKitInvariantError()` reads it — the same pattern `slackmark` and
  `slackmark-node` already use. Prefer the guard to `instanceof`.

## 0.4.0

### Minor Changes

- [#86](https://github.com/SirajChokshi/slackmark/pull/86) [`df01411`](https://github.com/SirajChokshi/slackmark/commit/df014119800fee1aedec4cadca2a17bada7ed07a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Reject `input` blocks on the message surface.

  Slack accepts `input` only in modals and home tabs, but `assertBlockKitData(data, "message")` let one through. It now throws `BlockKitInvariantError` with code `surface_mismatch`, matching how `alert` is already checked for modals.

  **Breaking for validation callers.** A payload containing an `input` block that validated against the message surface before will now throw. Pass `"modal"` or `"home"` for such payloads. Rendering is unaffected: `<BlockKit />` still draws `input` blocks on every surface.

### Patch Changes

- [#93](https://github.com/SirajChokshi/slackmark/pull/93) [`2d65810`](https://github.com/SirajChokshi/slackmark/commit/2d658106ad1b2406802cb06e49528ffe0254f750) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Never throw when a block field holds a non-string value.

  `react-blockkit` renders untrusted Block Kit JSON, so any leaf can be the wrong type. Three
  fields passed their value straight to React as a child, and an object there throws
  `Objects are not valid as a React child`, which takes down the host app's whole tree rather
  than degrading one block: `file.external_id`, `raw_text`/`raw_number` cell `text` in both
  `table` and `data_table`, and `icon_button.icon` in `context_actions`. Each now falls back to
  the visible labelled fallback instead.

  Two related fields stringified into DOM attributes as `[object Object]` and are now guarded
  the same way: a non-string `block_id`, and `timepicker.initial_time` / `file_input.filetypes`.

  A new `total-rendering` suite enumerates every leaf of every seeded block and element payload,
  replaces it with an object, and asserts no throw and no `[object Object]`, so the next field
  added is covered without anyone remembering to.

- [#87](https://github.com/SirajChokshi/slackmark/pull/87) [`e24e7df`](https://github.com/SirajChokshi/slackmark/commit/e24e7dfd5466df567a28b585e9ada88387d9b9e2) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - README corrections: the surface-compatibility note now lists all thirteen surface-restricted blocks instead of three, and the inventory and fidelity links point at the docs site rather than at `docs/coverage-matrix.md`, a Before/After remediation log that no longer ships in the tarball.

## 0.3.3

### Patch Changes

- [#80](https://github.com/SirajChokshi/slackmark/pull/80) [`be8ea05`](https://github.com/SirajChokshi/slackmark/commit/be8ea0520c38b608d06ab4c1d193062049b59ad2) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix markdown task-list layout so the checkbox replaces the bullet and the label sits on the same line.

- [#82](https://github.com/SirajChokshi/slackmark/pull/82) [`6c9a240`](https://github.com/SirajChokshi/slackmark/commit/6c9a2406a0fd5161120f38cab00ca3a6587f8e38) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Remove internal project narrative from the published READMEs. Documentation links no
  longer explain the repository's own hosting situation, the `react-blockkit` type notes
  no longer read as a maintainer to-do, and the coverage and style-baseline pointers
  describe what those documents contain rather than the review that produced them. No
  documented behaviour changes.

## 0.3.2

### Patch Changes

- [#45](https://github.com/SirajChokshi/slackmark/pull/45) [`be518d5`](https://github.com/SirajChokshi/slackmark/commit/be518d575fed707c356a5ce4734a071c458ceafa) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Proper inline icon glyphs (vendored, dependency-free) with Slack-measured sizing across preview controls

## 0.3.1

### Patch Changes

- [#36](https://github.com/SirajChokshi/slackmark/pull/36) [`595a0a4`](https://github.com/SirajChokshi/slackmark/commit/595a0a4ae67c900d6ec0812c9ae8a37400aeff60) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Align the shared Block Kit type surface so `slackmark` converter output satisfies `react-blockkit`'s typed input in strict positions (`satisfies BlockKitData`, `readonly RenderableBlock[]`), matching the documented pairing.

  - `slackmark` narrows fields to the domains Slack accepts and the converter emits: rich text `border` is `0 | 1` (was `number`), `header.level` is `1 | 2 | 3 | 4` (was `number`; `validateBlocks` already rejected other values), `image` requires exactly one of `image_url` or `slack_file` (both were optional), and `container.child_blocks` excludes blocks Slack rejects as children (`markdown`, `data_table`, `data_visualization`, nested `container`).
  - `react-blockkit` accepts explicit `undefined` on optional properties of its hand-written block data interfaces, so `exactOptionalPropertyTypes` consumers (including `slackmark` output typed as `?: T | undefined`) assign cleanly — consistent with its `DeepReadonly`-derived types, which already did.

- [#38](https://github.com/SirajChokshi/slackmark/pull/38) [`76737d0`](https://github.com/SirajChokshi/slackmark/commit/76737d09fbcbb07c55df5ceb62eb8fff5b0c989a) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix Slack date token rendering: `{date_slash}` now renders month-first (`02/18/2014`) instead of day-first, and `{date}` / `{date_pretty}` include the ordinal and year (`February 18th, 2014`) as Slack does, instead of `February 18`.

- [#37](https://github.com/SirajChokshi/slackmark/pull/37) [`45a4101`](https://github.com/SirajChokshi/slackmark/commit/45a41011d0b1a16eb2df90392377289d71c65812) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - mrkdwn tokenizer: `<@U123|label>` user mentions now split the legacy label instead of rendering the raw `U123|label` as the handle, and labeled broadcasts (`<!here|here>`, `<!everyone|all>`) render as `@here`/`@everyone` mention chips instead of falling through to the link branch and rendering plain label text.

- [#34](https://github.com/SirajChokshi/slackmark/pull/34) [`61878dd`](https://github.com/SirajChokshi/slackmark/commit/61878dd84fe0069c8328611903028cc8d059d3f0) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - `rich_text_preformatted` now renders the full inline union the way Slack does: user/usergroup/channel/team mentions, broadcasts, emoji, dates, and colors appear as plain code text (`@name`, `#channel`, `:emoji:`, formatted date) instead of an unhandled-element chip. The strict validator no longer rejects these payloads (Slack accepts them), and the preformatted element type widens to match. Unknown runtime shapes still surface the visible fallback chip.

- [#29](https://github.com/SirajChokshi/slackmark/pull/29) [`fb841ca`](https://github.com/SirajChokshi/slackmark/commit/fb841ca23469595081ec4c30d5c8987d5b70ebfb) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Stop shipping `import "./base.css"` in the published type declarations. No `base.css` file ships in `dist/`, so `dist/index.d.ts` failed module resolution for every consumer that type-checks declarations (`skipLibCheck: false`) and for packaging checkers like `@arethetypeswrong/cli`. The stylesheet still reaches `dist/styles.css` through a Vite-only bundle entry, and CI now packs and checks `react-blockkit` with publint and attw.

- [#28](https://github.com/SirajChokshi/slackmark/pull/28) [`5437082`](https://github.com/SirajChokshi/slackmark/commit/5437082f22e6cd257b623e9f9c7526488cf2bd6f) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Radio button groups now stay mutually exclusive. The radio `name` attribute came from the optional `action_id`, so radios without one were unnamed (multiple options selectable at once, broken arrow-key navigation) and two blocks legally reusing the same `action_id` captured each other's selection. Each choice group now uses a per-instance `useId()` name.

## 0.3.0

### Minor Changes

- [#17](https://github.com/SirajChokshi/slackmark/pull/17) [`67a7182`](https://github.com/SirajChokshi/slackmark/commit/67a71828edfe496960f944e56f99272fa4b19aa6) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - BREAKING: Remove ignored component props ahead of the 0.3.0 release.

  - Replace `TextProps.maxLength` by truncating `text.text` before rendering or validating it with `assertTextObjectData`.
  - Replace `TextProps.path` with the `path` argument on `assertTextObjectData` when diagnostics need a custom location.
  - Replace `ImageElementProps.path` with the `path` argument on `assertImageElementData`.
  - Replace the ignored `path` props on `ButtonElement`, `ChoiceGroup`, `OverflowElement`, and `SelectElement` with the `path` argument on `assertInteractiveElementData`.
  - CommonJS consumers now resolve a CJS declaration entry instead of the ESM declaration file.

### Patch Changes

- [#15](https://github.com/SirajChokshi/slackmark/pull/15) [`0ef72a3`](https://github.com/SirajChokshi/slackmark/commit/0ef72a3fa385116df8e600213709d1d21dcac66b) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Interactive elements (buttons, selects, choice groups, inputs) no longer run the strict validator during render. Like every other component they now gate only the fields they dereference: malformed elements degrade to the visible fallback, and payloads that merely exceed Slack limits (e.g. long button labels) render instead of falling back. `assertBlockKitData` / `parseBlockKitData` remain the strict acceptance API.

## 0.2.0

### Minor Changes

- [#6](https://github.com/SirajChokshi/slackmark/pull/6) [`1c8a7cd`](https://github.com/SirajChokshi/slackmark/commit/1c8a7cdec0086809fe25ef7bf1002410b1279bcf) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Harden Block Kit rendering with complete core block coverage, safe unknown-shape fallbacks, deterministic SSR, and corrected rich-text, mrkdwn, table, chart, and accessibility behavior.

- [#10](https://github.com/SirajChokshi/slackmark/pull/10) [`5e38f5e`](https://github.com/SirajChokshi/slackmark/commit/5e38f5ebbfc88af07cc87b178f264815b5bc8309) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match measured Slack Block Kit Builder rendering for charts, tables, and block spacing. data_visualization charts are rebuilt as width-responsive SVG with Slack's measured plot geometry, series palette, gridlines, ticks, axis labels, and legend; data_table gains the measured header bar (title, filter, icon buttons), banded grid, and pagination chrome; table blocks use the measured hairline grid, content sizing, and cell metrics; header levels, list indentation and bullet glyphs, blockquote bars, preformatted chrome, context text, and the dark message surface are corrected to measured values. Visual output changes intentionally across these blocks.

### Patch Changes

- [#11](https://github.com/SirajChokshi/slackmark/pull/11) [`016bffd`](https://github.com/SirajChokshi/slackmark/commit/016bffd65932833cf18fe99c1e08d49f78ea6a19) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix data_table filter crash on malformed cells (every filter projection now returns a real string) and stabilize the chart width callback ref (useCallback + synchronous initial measurement, ending ResizeObserver churn on re-renders).
