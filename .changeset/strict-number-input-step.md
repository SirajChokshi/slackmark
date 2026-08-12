---
"react-blockkit": patch
---

Treat `number_input` `is_decimal_allowed` as decimal (`step="any"`) only when the value is boolean `true`. Truthy non-booleans such as `"true"`, `"false"`, or `1` now use integer step like `false`.
