---
"slackmark": patch
---

Keep a visible line break between coalesced Markdown paragraphs in Slack. Adjacent `rich_text_section`s were concatenated with no `\n`, so a blank line in the source rendered as one glued line.
