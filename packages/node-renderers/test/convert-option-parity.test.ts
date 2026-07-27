import { describe, expect, it } from "vitest";

import { isConfigurationError } from "slackmark";

import { createNodeConverter } from "../src/create-node-converter.js";

/**
 * Every option value the factory rejects must also be rejected per call. `convert()`
 * routes through `convertWithContext`, which overrides `overflow` before the core
 * resolver ever sees the caller's value, so an invalid `overflow` used to be silently
 * ignored on this seam alone.
 */
describe("per-call option validation matches the factory", () => {
  it.each([
    ["overflow", "bogus"],
    ["strategy", "bogus"],
    ["enableMath", "yes"],
    ["enableInlineMath", "yes"],
    ["enableFrontmatter", "yes"],
    ["capabilities", "bogus"],
  ])("rejects %s=%s on convert() as the factory does", async (key, value) => {
    expect(() => createNodeConverter({ [key]: value } as never)).toThrow(
      expect.objectContaining({ name: "ConfigurationError" }),
    );
    const converter = createNodeConverter();
    try {
      await expect(converter.convert("# x", { [key]: value } as never)).rejects.toSatisfy(
        isConfigurationError,
      );
      await expect(converter.convertToMessages("# x", { [key]: value } as never)).rejects.toSatisfy(
        isConfigurationError,
      );
    } finally {
      await converter.close();
    }
  });
});
