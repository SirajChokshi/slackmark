---
"slackmark": minor
---

Raw Slack entity syntax in markdown now converts to native rich text elements instead of passing through (or being mangled) as literal text. `<@U…>`, `<#C…|label>`, `<!subteam^S…>`, `<!here>`, `<!channel>`, `<!everyone>`, and `<!date^ts^format^url|fallback>` become `user`, `channel`, `usergroup`, `broadcast`, and `date` elements — no resolvers required, since these tokens already carry Slack IDs. Slack-style labeled autolinks (`<https://url|label>`) split into proper link elements. Previously `<@U123>` rendered literally in Slack (rich text is never re-parsed as mrkdwn) and `<!here>` was silently mangled to `!here>`.
