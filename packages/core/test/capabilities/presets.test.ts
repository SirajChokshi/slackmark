import { describe, expect, it } from "vitest";

import { CAPABILITY_PRESETS, resolveCapabilities } from "../../src/capabilities/capabilities.js";
import { ConfigurationError } from "../../src/errors.js";
import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

describe("capability presets", () => {
  it("latest enables all flags", () => {
    const flags = CAPABILITY_PRESETS.latest;
    expect(Object.values(flags).every(Boolean)).toBe(true);
  });

  it("conservative is richText-only", () => {
    const flags = CAPABILITY_PRESETS.conservative;
    expect(flags.richText).toBe(true);
    expect(flags.markdownBlock).toBe(false);
    expect(flags.tableBlock).toBe(false);
    expect(flags.dataVisualization).toBe(false);
  });

  it("dated presets are cumulative", () => {
    expect(CAPABILITY_PRESETS["2025-02"].markdownBlock).toBe(true);
    expect(CAPABILITY_PRESETS["2025-02"].tableBlock).toBe(false);
    expect(CAPABILITY_PRESETS["2025-08"].tableBlock).toBe(true);
    expect(CAPABILITY_PRESETS["2026-03"].headerLevel).toBe(true);
    expect(CAPABILITY_PRESETS["2026-05"].dataTable).toBe(true);
    expect(CAPABILITY_PRESETS["2026-06"].dataVisualization).toBe(true);
  });

  it("overrides work with presets", () => {
    const flags = resolveCapabilities("conservative", { markdownBlock: true });
    expect(flags.richText).toBe(true);
    expect(flags.markdownBlock).toBe(true);
    expect(flags.tableBlock).toBe(false);
  });

  it("unknown preset names throw ConfigurationError instead of resolving to latest", () => {
    expect(() => resolveCapabilities("2026-04" as never)).toThrowError(ConfigurationError);
    expect(() => resolveCapabilities("2026-04" as never)).toThrowError(
      /Unknown capability preset "2026-04"; use one of: latest, conservative/,
    );
  });

  it("convert rejects with ConfigurationError for an unknown preset name", async () => {
    await expect(convert("# Hi", { capabilities: "consrvative" as never })).rejects.toThrowError(
      ConfigurationError,
    );
  });

  it("same doc differs under latest vs conservative", async () => {
    const md = `# Title

- [ ] task

| a | b |
| - | - |
| 1 | 2 |

\`\`\`mermaid
pie
"A" : 1
\`\`\`
`;
    const latest = await convert(md, { capabilities: "latest" });
    const conservative = await convert(md, { capabilities: "conservative" });
    validateBlocks(latest.blocks);
    validateBlocks(conservative.blocks);

    expect(latest.blocks.some((b) => b.type === "markdown")).toBe(true);
    expect(latest.blocks.some((b) => b.type === "table")).toBe(true);
    expect(latest.blocks.some((b) => b.type === "data_visualization")).toBe(true);

    expect(conservative.blocks.some((b) => b.type === "markdown")).toBe(false);
    expect(conservative.blocks.some((b) => b.type === "table")).toBe(false);
    expect(conservative.blocks.some((b) => b.type === "data_visualization")).toBe(false);
    expect(conservative.degradations.length).toBeGreaterThan(0);
  });
});
