---
"react-blockkit": minor
---

Rich text and mrkdwn dates read like Slack's. `{time}` and `{time_secs}` use the Builder's 12-hour clock (`2:46 AM`, `2:46:40 AM`), `{date_long_full}` carries the ordinal like `{date}`, the pretty tokens collapse to `today`/`yesterday`/`tomorrow`, and `{ago}` is relative to now. The server still renders in UTC without a clock (deterministic markup); the client re-labels every date in the viewer's zone after mount, the way the datetimepicker already did. Verified pixel-exact against the Block Kit Builder in both themes.
