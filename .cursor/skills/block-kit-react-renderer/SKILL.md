---
name: block-kit-react-renderer
description: Extends the typed, composable React Block Kit renderer and its invariant guards. Use when adding blocks, elements, Slack type augmentations, render behavior, interactions, resolvers, or tests under packages/react-renderer.
paths:
  - "packages/react-renderer/**/*.{ts,tsx}"
---

# Block Kit React Renderer

The public contract is:

```tsx
<BlockKit data={payloadOrJsonString} />
```

Every layout block and reusable element must also remain independently
composable.

## Sources of truth

1. `@slack/types` for SDK-supported TypeScript shapes.
2. Current `docs.slack.dev` references for fields, limits, nesting, and
   surfaces.
3. The Block Kit Builder for visual behavior.
4. Local augmented types only for documented fields missing upstream.

Do not import `@slack/web-api` just to obtain Block Kit types.

## Adding or changing a shape

1. Confirm the current Slack docs and installed `@slack/types` declaration.
2. Prefer the upstream type unchanged.
3. If upstream is incomplete, add the narrowest documented augmentation in
   `src/types.ts` and note it in the package README.
4. Add named limits in `src/constants.ts`.
5. Add structural, limit, nesting, aggregate, and surface checks in
   `src/validation.ts`.
6. Export an independently usable component.
7. Add the exhaustive dispatch case in `src/Block.tsx`.
8. Add a valid fixture and at least one invalid boundary test.
9. Add or update the Builder harvest fixture before claiming visual parity.

## Component rules

- Public props are immutable interfaces with explicit exported return types.
- Components accept the Slack object as `block` or `element`; do not explode
  Slack fields into unrelated props.
- Standalone components run the same guards as `<BlockKit />`.
- Unknown block and element discriminators throw `BlockKitInvariantError`.
- Render user strings as React text nodes. Never use `dangerouslySetInnerHTML`.
- Protocol-check links before assigning `href`.
- Keep resolvers and action handling in `BlockKitProvider`; no global state.
- Derive render state during render. Use effects only for external
  synchronization.
- Preserve exhaustive switches with `assertNever`.
- Keep validation paths in Slack JSON notation.

## Testing

Use complete typed fixtures and hand-written action collectors. Module mocking
is prohibited.

Required checks:

```bash
pnpm --filter gfm-to-slack-react typecheck
pnpm exec oxlint --type-aware packages/react-renderer
pnpm --filter gfm-to-slack-react test
pnpm --filter gfm-to-slack-react build
```

Follow the repository `code-standards` skill and the attached React best
practices. A renderer change is incomplete if declarations, CJS/ESM output, or
precompiled CSS fail.
