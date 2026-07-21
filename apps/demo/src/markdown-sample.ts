/**
 * Prefill document for the /markdown playground. Exercises the pipeline's
 * marquee features: headings, inline styles, links, every list flavor,
 * quotes and GitHub admonitions, GFM tables, fenced code, and a mermaid
 * pie chart that converts to Slack's native data_visualization block.
 */
export const SHOWCASE_MARKDOWN: string = `# Release notes — v2.4

**gfm-to-slack** turns GitHub-Flavored Markdown into *native* Block Kit — no ~~screenshots~~, just \`blocks\`.

## Highlights

- Faster cold starts across every runtime
- New [hosted renderer adapters](https://github.com/SirajChokshi/gfm-to-slack)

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
import { convert } from "gfm-to-slack";

const { blocks } = await convert(releaseNotes);
await slack.chat.postMessage({ channel, blocks });
\`\`\`

\`\`\`mermaid
pie title Rollout by cohort
  "Stable" : 68
  "Beta" : 24
  "Canary" : 8
\`\`\`
`;
