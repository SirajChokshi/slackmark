---
name: stylex-react-library
description: Authors and validates StyleX styles for the portable React Block Kit renderer. Use when editing StyleX tokens, themes, component styles, Vite/Vitest transforms, or the precompiled CSS distribution in packages/react-renderer.
paths:
  - "packages/react-renderer/**/*.{ts,tsx,css,json}"
---

# StyleX React Library

Use StyleX as an author-time compiler. Consumers receive JavaScript plus
`dist/styles.css` and must not need a StyleX transform.

## Before editing

1. Read `packages/react-renderer/package.json`, `vite.config.ts`,
   `vitest.config.ts`, and `src/tokens.stylex.ts`.
2. Keep React and React DOM as peer dependencies.
3. Keep `@stylexjs/stylex` as a package dependency and
   `@stylexjs/unplugin` as a development dependency.

## Authoring rules

- Put `stylex.create`, `stylex.defineVars`, and `stylex.createTheme` at module
  scope.
- Put shared semantic values in `tokens.stylex.ts`; do not duplicate Slack
  colors, typography, spacing, radii, or borders in component modules.
- Use descriptive style keys.
- Use longhand properties where shorthands could conflict. Multi-value
  shorthands are forbidden.
- Conditional values require a `default` member:

```ts
color: { default: tokens.link, ":hover": tokens.linkHover }
```

- Numbers mean pixels. Spell out non-pixel units as strings.
- Compose styles left to right with `stylex.props`; variants and caller
  overrides come after base styles.
- Apply generated props to DOM elements, not opaque React components.
- Dynamic values such as chart coordinates may use React's `style` prop only
  when they cannot be represented as a finite StyleX variant.

## Build and test transforms

- Production uses `@stylexjs/unplugin/vite` and must emit a single
  `dist/styles.css`.
- Vitest uses the Rollup adapter in dev mode. Do not switch tests to the Vite
  adapter: its shared-store interval can delay process shutdown.
- Preserve the package `./styles.css` export and CSS `sideEffects` declaration.
- This repository uses oxlint and oxfmt, never ESLint or Prettier.

## Verification

Run, in order:

```bash
pnpm --filter gfm-to-slack-react typecheck
pnpm exec oxlint --type-aware packages/react-renderer
pnpm --filter gfm-to-slack-react test
pnpm --filter gfm-to-slack-react build
```

Inspect `dist/styles.css` after a build. It must contain StyleX atomic rules and
theme variables, not only `base.css`.

## Reference

The public
[shadcn-labs tailwind-to-stylex skill](https://github.com/shadcn-labs/skills/tree/main/skills/tailwind-to-stylex)
is a useful source for current StyleX syntax and common authoring mistakes.
