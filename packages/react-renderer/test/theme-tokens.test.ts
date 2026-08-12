import { describe, expect, it } from "vitest";

import { tokens } from "../src/index.js";
import { styles } from "../src/styles.js";

const unusedThemeTokens = ["codeSurface", "focus", "space6", "textFaint"] as const;

type UnusedThemeToken = (typeof unusedThemeTokens)[number];

// Reintroducing any of these keys onto the public `tokens` export makes this
// assignment a type error (`false` is not assignable to `true`).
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

  it("keeps live neighbors of the dropped tokens", () => {
    const names: readonly string[] = Object.keys(tokens);

    expect(names).toEqual(
      expect.arrayContaining([
        "codeBorder",
        "codeText",
        "fadedText",
        "info",
        "inlineCodeSurface",
        "space5",
        "textSecondary",
      ]),
    );
  });

  it("compiles styles against the live token group", () => {
    // Importing `styles` fails typecheck if a StyleKey still referenced a
    // deleted token. Runtime: the compiled style map stays populated.
    expect(Object.keys(styles).length).toBeGreaterThan(0);
  });
});
