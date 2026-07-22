---
"react-blockkit": patch
---

Interactive elements (buttons, selects, choice groups, inputs) no longer run the strict validator during render. Like every other component they now gate only the fields they dereference: malformed elements degrade to the visible fallback, and payloads that merely exceed Slack limits (e.g. long button labels) render instead of falling back. `assertBlockKitData` / `parseBlockKitData` remain the strict acceptance API.
