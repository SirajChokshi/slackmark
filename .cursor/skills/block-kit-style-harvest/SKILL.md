---
name: block-kit-style-harvest
description: Reverse-engineers Slack Block Kit Builder preview DOM, computed styles, tokens, and interaction states into reproducible fixtures. Use when measuring Slack fidelity, updating StyleX tokens, adding visual fixtures, or investigating a renderer mismatch.
paths:
  - "packages/react-renderer/**/*"
---

# Block Kit Style Harvest

Treat Slack's Block Kit Builder preview as the visual source of truth. Do not
guess values that can be measured.

## One-fixture workflow

1. Open `https://app.slack.com/block-kit-builder/` and confirm the user is
   signed in.
2. Lock the browser while automating. Unlock it as soon as the inspection slice
   is complete.
3. Load one minimal fixture that isolates the target block or element.
4. Capture:
   - exact input JSON
   - preview screenshot in light mode
   - DOM sketch: tag hierarchy, roles, and meaningful attributes
   - computed font, color, background, border, radius, shadow, size, spacing,
     alignment, overflow, and white-space values
   - relevant CSS custom properties and their resolved values
5. Repeat in dark mode.
6. For interactive elements, capture default, hover, focus-visible, active,
   disabled, selected, error, and open states that exist.
7. Encode recurring values as semantic StyleX tokens. Do not copy Slack's
   generated class names.
8. Implement or update the matching component.
9. Compare a deterministic local screenshot with the Slack reference. Record
   the viewport, device scale factor, browser, theme, and font availability.

## Permutation matrix

Cover every legal dimension rather than collecting ad hoc screenshots:

- all layout block types
- every section accessory and actions/input element
- text type, style combinations, wrapping, truncation, and long content
- rich-text container and inline element types
- empty/minimum/maximum legal arrays and dimensions
- default and explicit variants
- message, modal, and Home surfaces where documented
- light and dark themes

Keep fixtures small. Add composition fixtures only after isolated fixtures pass.

## Evidence rules

- Distinguish observed values from inferred values.
- Store unknowns as open questions; do not silently encode guesses as tokens.
- Never collect cookies, tokens, workspace secrets, private messages, or user
  data. Use synthetic fixture content only.
- If Builder and the Slack client differ, record both and prioritize the
  product surface named by the acceptance test.

## Done criteria

A harvested permutation is done only when the JSON, screenshot, DOM sketch,
computed-style record, renderer fixture, and visual comparison all correspond
to the same case.
