import { describe, expect, it } from "vitest";

import { tokens } from "../src/index.js";

const unusedThemeTokens = ["codeSurface", "focus", "space6", "textFaint"] as const;

type UnusedThemeToken = (typeof unusedThemeTokens)[number];

// Reintroducing any of these keys onto the public `tokens` export makes this
// assignment a type error (`false` is not assignable to `true`). knip and
// typecheck do not fail on unused object keys of a used export.
const unusedThemeTokensStayDeleted: Extract<keyof typeof tokens, UnusedThemeToken> extends never
  ? true
  : false = true;

describe("StyleX theme tokens", () => {
  it("does not export unused public token keys", () => {
    const names: readonly string[] = Object.keys(tokens);

    expect(unusedThemeTokensStayDeleted).toBe(true);
    for (const name of unusedThemeTokens) {
      expect(names).not.toContain(name);
    }
  });
});
