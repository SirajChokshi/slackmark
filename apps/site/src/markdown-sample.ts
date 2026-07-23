/**
 * Prefill documents for the /markdown playground. Each template exercises a
 * different slice of the GFM → Block Kit pipeline.
 */

export interface MarkdownTemplate {
  readonly description: string;
  readonly id: string;
  readonly label: string;
  readonly markdown: string;
}

export const MARKDOWN_TEMPLATES: readonly MarkdownTemplate[] = [
  {
    id: "release",
    label: "Release notes",
    description: "Headings, lists, table, code, and mermaid pie",
    markdown: `# Release notes — v2.4

**SlackMark** compiles GitHub-Flavored Markdown into *native* Block Kit — no ~~screenshots~~, just \`blocks\`.

## Highlights

- Faster cold starts across every runtime
- New [hosted renderer adapters](https://github.com/SirajChokshi/slackmark)

1. Update the SDK
2. Run the migration
3. Ship it

- [x] Docs updated
- [ ] Changelog announced

> Shipping is a feature — this release closes 24 issues.

> [!TIP]
> Pin the SDK to \`~2.4.0\` until the next LTS lands.

| Region    | p95 before | p95 after |
| --------- | ---------- | --------- |
| us-east-1 | 412 ms     | 188 ms    |
| eu-west-1 | 398 ms     | 176 ms    |

\`\`\`ts
import { convert } from "slackmark";

const { blocks } = await convert(releaseNotes);
await slack.chat.postMessage({ channel, blocks });
\`\`\`

\`\`\`mermaid
pie title Rollout by cohort
  "Stable" : 68
  "Beta" : 24
  "Canary" : 8
\`\`\`
`,
  },
  {
    id: "incident",
    label: "Incident update",
    description: "Status, impact fields, checklist, and timeline",
    markdown: `# API latency incident

🔴 **Investigating** elevated p95 latency in \`us-east-1\`.

| | |
| --- | --- |
| **Started** | 18 minutes ago |
| **Impact** | 12% of requests |
| **Commander** | @on-call |
| **Service** | Public API |

## Timeline

1. \`14:02\` — Alert fired on p95 > 800 ms
2. \`14:06\` — Rolled back canary to 0%
3. \`14:11\` — Digging into Redis connection pool

## Next steps

- [x] Page on-call and open war room
- [x] Freeze deploys
- [ ] Confirm customer-facing error budget burn
- [ ] Post all-clear when p95 < 250 ms for 15 min

> [!WARNING]
> Do not restart the Redis cluster without the commander present.
`,
  },
  {
    id: "standup",
    label: "Standup notes",
    description: "Short status with task lists and a quote",
    markdown: `# Design Systems standup — Wed

**Yesterday**
- Shipped button focus ring fix
- Reviewed the Block Kit preview PR

**Today**
- [ ] Wire changelog templates into the demo
- [ ] Pair on table cell truncation
- [ ] Draft RFC for emoji shortcodes

**Blockers**
- Waiting on Slack app credentials for the staging workspace

> “Make the change easy, then make the easy change.” — Kent Beck
`,
  },
  {
    id: "rfc",
    label: "RFC proposal",
    description: "Structured proposal with table and callouts",
    markdown: `# RFC: Native Slack entities in rich text

**Author:** @siraj · **Status:** Proposed · **Target:** 0.3.0

## Summary

Parse Slack entity tokens in markdown (\`<@U…>\`, \`<#C…>\`, \`<!here>\`) into native rich text elements instead of literal text.

## Motivation

Rich text is never re-parsed as mrkdwn. Today \`<@U123>\` shows up literally in Slack, and \`<!here>\` is silently mangled.

## Alternatives

| Option | Pros | Cons |
| ------ | ---- | ---- |
| Keep literals | Zero risk | Mentions do not ping |
| Resolve via API | Pretty labels | Needs tokens + network |
| **Native entities** | Correct + offline | Slightly larger AST |

## Proposal

1. Detect well-formed Slack tokens during inline parsing
2. Emit \`user\` / \`channel\` / \`broadcast\` / \`date\` elements
3. Leave unknown angle-bracket forms as plain text

> [!NOTE]
> No resolvers required — these tokens already carry Slack IDs.

## Open questions

- Should labeled autolinks (\`<https://url|label>\`) split the same way?
- Do we degrade when a token is truncated mid-stream?
`,
  },
  {
    id: "research",
    label: "Research brief",
    description: "Findings list, links, and a mermaid chart",
    markdown: `# Research brief: preview iframe CSS

## Question

Why does Tailwind in the demo iframe stomp StyleX Block Kit styles?

## Findings

1. Vite serves linked CSS as JS modules; the iframe \`link\` sheet never applies
2. Tailwind preflight resets button / list styles inside the iframe document
3. Inlining \`react-blockkit/styles.css\` into a \`<style>\` tag restores StyleX layers

## Recommendation

Keep playground chrome on the host page. Inject only Block Kit + Slack chrome CSS into the iframe — no Tailwind.

See the [StyleX layer docs](https://stylexjs.com/) and our \`preview-frame.tsx\` notes.

\`\`\`mermaid
pie title CSS sources in the iframe
  "Block Kit StyleX" : 70
  "Slack chrome" : 25
  "Other" : 5
\`\`\`
`,
  },
];

export const DEFAULT_MARKDOWN_TEMPLATE_ID: string = "release";

export function findMarkdownTemplate(id: string): MarkdownTemplate | undefined {
  return MARKDOWN_TEMPLATES.find((template) => template.id === id);
}

export function requireMarkdownTemplate(id: string): MarkdownTemplate {
  const template = findMarkdownTemplate(id);
  if (template === undefined) {
    throw new Error(`Unknown markdown template: ${id}`);
  }
  return template;
}
