---
"react-blockkit": patch
---

`rich_text_preformatted` now renders the full inline union the way Slack does: user/usergroup/channel/team mentions, broadcasts, emoji, dates, and colors appear as plain code text (`@name`, `#channel`, `:emoji:`, formatted date) instead of an unhandled-element chip. The strict validator no longer rejects these payloads (Slack accepts them), and the preformatted element type widens to match. Unknown runtime shapes still surface the visible fallback chip.
