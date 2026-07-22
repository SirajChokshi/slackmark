---
"slackmark": patch
---

Scope image renderer and Slack uploader failures to the mermaid fence they occur in. Previously a throwing `ImageRenderer.render` or `SlackUploader.upload` escaped to the converter's top-level guard and degraded the entire document to a single plain-text section; now the failure records a degradation and the fence falls back to its preformatted source while the rest of the document converts normally.
