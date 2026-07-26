---
"react-blockkit": minor
---

Reject `input` blocks on the message surface.

Slack accepts `input` only in modals and home tabs, but `assertBlockKitData(data, "message")` let one through. It now throws `BlockKitInvariantError` with code `surface_mismatch`, matching how `alert` is already checked for modals.

**Breaking for validation callers.** A payload containing an `input` block that validated against the message surface before will now throw. Pass `"modal"` or `"home"` for such payloads. Rendering is unaffected: `<BlockKit />` still draws `input` blocks on every surface.
