// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";

function renderUnmatchedBrackets(size: number): number {
  const start = performance.now();
  renderToStaticMarkup(<BlockKit data={[{ type: "markdown", text: "[".repeat(size) }]} />);
  return performance.now() - start;
}

describe("Markdown parser complexity", () => {
  it("keeps large unmatched link openers within a bounded linear envelope", () => {
    renderUnmatchedBrackets(10_000);
    const samples = [100_000, 200_000, 400_000].map(renderUnmatchedBrackets);
    const smallest = samples[0] ?? 0;
    const largest = samples[2] ?? Number.POSITIVE_INFINITY;

    expect(largest).toBeLessThan(smallest * 6 + 50);
    expect(largest).toBeLessThan(2_000);
  });
});
