---
"react-blockkit": patch
---

Fix Slack date token rendering: `{date_slash}` now renders month-first (`02/18/2014`) instead of day-first, and `{date}` / `{date_pretty}` include the ordinal and year (`February 18th, 2014`) as Slack does, instead of `February 18`.
