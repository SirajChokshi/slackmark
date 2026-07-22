---
"react-blockkit": patch
---

mrkdwn tokenizer: `<@U123|label>` user mentions now split the legacy label instead of rendering the raw `U123|label` as the handle, and labeled broadcasts (`<!here|here>`, `<!everyone|all>`) render as `@here`/`@everyone` mention chips instead of falling through to the link branch and rendering plain label text.
