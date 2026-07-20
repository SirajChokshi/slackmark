import { describe, expect, it } from "vitest";

import { convert } from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

const KITCHEN_SINK = `---
title: demo
---

# Kitchen Sink

Intro with **bold**, *italic*, ~~strike~~, \`code\`, [link](https://example.com), and :tada:.

## Tasks

- [ ] open
- [x] closed

## List

1. first
2. second
   - nested

## Quote

> [!WARNING]
> Watch out

## Table

| Name | Score |
| :--- | ----: |
| Ada  | 10    |
| Bob  | **9** |

## Code

\`\`\`python
print("hi")
\`\`\`

## Chart

\`\`\`mermaid
pie title Share
"A" : 60
"B" : 40
\`\`\`

## Diagram

\`\`\`mermaid
flowchart LR
  A-->B
\`\`\`

## Image

![Cat](https://example.com/cat.png)

---

Footnote ref[^1]

[^1]: Footnote body.
`;

describe("kitchen sink snapshot", () => {
  it("converts comprehensively", async () => {
    const result = await convert(KITCHEN_SINK, {
      enableFrontmatter: true,
    });
    validateBlocks(result.blocks);
    expect(result.text.trim().length).toBeGreaterThan(0);
    expect(result.blocks.length).toBeGreaterThan(5);
    expect(result).toMatchSnapshot();
  });
});
