---
"slackmark": patch
---

Never emit Slack-invalid link URLs: rich text `link` elements require absolute http(s)/mailto URLs, so relative markdown links (`[x](#frag)`, `[x](/path)`), anchors with relative hrefs, and non-embeddable images with non-http(s) URLs now degrade to text with the URL preserved as a suffix (with a degradation record) instead of producing payloads Slack rejects with `invalid_blocks`. The lone-image section fallback likewise stops emitting mrkdwn `<url|label>` links for invalid URLs, and a nested `<a>` no longer drops the outer anchor's collected label.
