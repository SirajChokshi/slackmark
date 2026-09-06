---
"react-blockkit": patch
---

Render Slack's agent blocks the way the Block Kit Builder does (measured 2026-09-05, light and dark): `task_card` and `plan` become 22.5px toggle bars — a 12px status glyph (spinner, check, or ring), a 13px tertiary-tone title, and a 13px caret — that collapse their details, sources, and tasks by default and stack 8px apart; `context_actions` feedback and icon buttons become adjacent 32px unstyled icon buttons with 18px glyphs in the secondary tone.
