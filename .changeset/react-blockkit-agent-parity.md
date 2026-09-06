---
"react-blockkit": patch
---

Render Slack's agent blocks the way the Block Kit Builder does (measured 2026-09-05, light and dark): `task_card` and `plan` become 22.5px toggle bars — a 12px status glyph (spinner, check, or ring), a 13px tertiary-tone title, and a 13px caret — that collapse their details, sources, and tasks by default (the caret turns down when expanded) and stack 8px apart; an expanded `task_card` shows its details and sources as 13px context text, and an expanded `plan` lays its tasks out as Slack's timeline — a hairline through status dots or the spinner beside 31px task headers whose details and sources are open by default; `context_actions` feedback and icon buttons become adjacent 32px unstyled icon buttons with 18px glyphs in the secondary tone.
