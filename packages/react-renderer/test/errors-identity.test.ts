// `instanceof` is unreliable for this error: the package ships an ESM and a CJS build,
// each with its own copy of the class, and a consumer can load both. These tests pin the
// guard's semantics; the cross-build assertion that needs two real copies lives in
// `scripts/check-built-error-identity.mjs`, which runs against `dist/`.
import { describe, expect, it } from "vitest";

import { BlockKitInvariantError, isBlockKitInvariantError } from "../src/errors.js";

const BRAND = Symbol.for("slackmark.error.blockKitInvariant");

describe("isBlockKitInvariantError", () => {
  it("recognises an error from this copy of the package", () => {
    const error = new BlockKitInvariantError("bad type", {
      code: "invalid_type",
      path: "blocks[0]",
    });

    expect(isBlockKitInvariantError(error)).toBe(true);
  });

  it("recognises an error from another copy of the package", () => {
    // What the CJS build's class looks like from the ESM build: a different class
    // object carrying the same registry-keyed brand.
    class AnotherCopy extends Error {
      static {
        Object.defineProperty(this.prototype, BRAND, { value: true });
      }
    }
    const fromAnotherCopy: unknown = new AnotherCopy("boom");

    expect(isBlockKitInvariantError(fromAnotherCopy)).toBe(true);
    expect(fromAnotherCopy instanceof BlockKitInvariantError).toBe(false);
  });

  it("does not match an error merely named BlockKitInvariantError", () => {
    const impostor = new Error("not ours");
    impostor.name = "BlockKitInvariantError";

    expect(isBlockKitInvariantError(impostor)).toBe(false);
  });

  it("does not propagate a hostile brand getter", () => {
    const hostile = {
      get [BRAND](): never {
        throw new Error("hostile getter");
      },
    };

    expect(() => isBlockKitInvariantError(hostile)).not.toThrow();
    expect(isBlockKitInvariantError(hostile)).toBe(false);
  });

  it("does not match non-errors", () => {
    for (const value of [undefined, null, 0, "", {}, [], true]) {
      expect(isBlockKitInvariantError(value)).toBe(false);
    }
  });

  it("brands the prototype without adding an own property to instances", () => {
    const error = new BlockKitInvariantError("bad", { code: "invalid_value", path: "blocks" });

    expect(Object.hasOwn(error, BRAND)).toBe(false);
    expect(Object.getOwnPropertyNames(error)).not.toContain(String(BRAND));
  });
});
