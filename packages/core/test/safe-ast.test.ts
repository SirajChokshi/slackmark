import { describe, expect, it } from "vitest";

import { walkSafeAst } from "../src/adapters/safe-ast.js";

describe("safe AST traversal budgets", () => {
  it.each(["dense", "sparse"] as const)(
    "does constant read work at maxNodes=1 for a huge %s child array",
    (kind) => {
      const target: unknown[] =
        kind === "dense"
          ? Array.from({ length: 100_000 }, () => ({ type: "text", value: "x" }))
          : [];
      if (kind === "sparse") {
        target.length = 100_000;
      }
      let nodePropertyReads = 0;
      let arrayPropertyReads = 0;
      let indexedReads = 0;
      const children = new Proxy(target, {
        get(value, property, receiver): unknown {
          arrayPropertyReads += 1;
          if (
            typeof property === "string" &&
            property.length > 0 &&
            Number.isInteger(Number(property))
          ) {
            indexedReads += 1;
          }
          return Reflect.get(value, property, receiver);
        },
      });
      const root = new Proxy(
        { type: "root", children },
        {
          get(value, property, receiver): unknown {
            nodePropertyReads += 1;
            return Reflect.get(value, property, receiver);
          },
        },
      );

      const result = walkSafeAst(root, () => undefined, { maxNodes: 1 });

      expect(result).toEqual({ visited: 1, work: 7, limited: true, limit: "nodes" });
      expect({ nodePropertyReads, arrayPropertyReads, indexedReads }).toEqual({
        nodePropertyReads: 6,
        arrayPropertyReads: 1,
        indexedReads: 0,
      });
    },
  );

  it("charges property reads before access and stops at maxWork", () => {
    let reads = 0;
    let visits = 0;
    const root = new Proxy(
      { type: "root", children: [] },
      {
        get(value, property, receiver): unknown {
          reads += 1;
          return Reflect.get(value, property, receiver);
        },
      },
    );

    const result = walkSafeAst(
      root,
      () => {
        visits += 1;
      },
      { maxNodes: 10, maxWork: 1 },
    );

    expect(result).toEqual({ visited: 1, work: 1, limited: true, limit: "work" });
    expect(reads).toBe(1);
    expect(visits).toBe(0);
  });

  it("does not expose partial child metadata when work expires before length", () => {
    let visits = 0;

    const result = walkSafeAst(
      { type: "root", children: [] },
      () => {
        visits += 1;
      },
      { maxNodes: 10, maxWork: 6 },
    );

    expect(result).toEqual({ visited: 1, work: 6, limited: true, limit: "work" });
    expect(visits).toBe(0);
  });
});
