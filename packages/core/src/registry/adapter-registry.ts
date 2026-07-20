import type { RootContent } from "mdast";

import type { NodeAdapter } from "../adapters/node-adapter.js";
import type { Block } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import type { CapabilityFlag } from "../capabilities/capabilities.js";
import type { BudgetClaim } from "../types.js";

/**
 * First-matching adapter wins; candidates tried in order with capability/budget gates.
 */
export class AdapterRegistry {
  private readonly adapters: ReadonlyArray<NodeAdapter>;

  constructor(adapters: ReadonlyArray<NodeAdapter>) {
    this.adapters = adapters;
  }

  async emit(node: RootContent, ctx: ConversionContext): Promise<ReadonlyArray<Block>> {
    for (const adapter of this.adapters) {
      if (!adapter.match(node, ctx)) {
        continue;
      }
      const candidates = adapter.plan(node, ctx);
      let budgetBlocked = false;
      let emittedEmpty = false;
      for (const candidate of candidates) {
        if (!capabilitiesAllow(candidate.requires, ctx)) {
          continue;
        }
        const beforeClaim = ctx.budget.snapshot();
        if (!tryClaim(candidate.budget, ctx)) {
          budgetBlocked = true;
          continue;
        }
        const blocks = await candidate.emit(ctx);
        if (blocks.length === 0) {
          // Release the reservation and try the next candidate (e.g. mermaid fallback).
          ctx.budget.restore(beforeClaim);
          emittedEmpty = true;
          continue;
        }
        return blocks;
      }
      // Intentional empty emits (SkipAdapter, empty HTML) already recorded their own
      // degradations; do not double-flag when nothing was budget-blocked.
      if (emittedEmpty && !budgetBlocked) {
        return [];
      }
      ctx.degradations.add({
        nodeType: node.type,
        from: "adapter",
        to: "empty",
        reason: budgetBlocked
          ? "Message budget exhausted (blocks/chars/charts); content omitted"
          : "All candidates failed capability/budget gates",
        path: ctx.path,
      });
      return [];
    }

    ctx.degradations.add({
      nodeType: node.type,
      from: node.type,
      to: "skip",
      reason: "No adapter matched node",
      path: ctx.path,
    });
    return [];
  }
}

function capabilitiesAllow(
  requires: ReadonlyArray<CapabilityFlag> | undefined,
  ctx: ConversionContext,
): boolean {
  if (requires === undefined) {
    return true;
  }
  for (const flag of requires) {
    if (!ctx.config.capabilities[flag]) {
      return false;
    }
  }
  return true;
}

function tryClaim(claim: BudgetClaim | undefined, ctx: ConversionContext): boolean {
  return ctx.budget.tryReserveClaim(claim);
}
