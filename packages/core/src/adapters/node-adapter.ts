import type { RootContent } from "mdast";

import type { Block } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import type { CapabilityFlag } from "../capabilities/capabilities.js";
import type { BudgetClaim } from "../types.js";

export type { BudgetClaim };

/**
 * Ordered emission candidate for an adapter.
 */
export interface Candidate {
  readonly requires?: ReadonlyArray<CapabilityFlag>;
  readonly budget?: BudgetClaim;
  emit(ctx: ConversionContext): ReadonlyArray<Block> | Promise<ReadonlyArray<Block>>;
}

/**
 * mdast node → Block Kit adapter seam.
 */
export interface NodeAdapter {
  match(node: RootContent, ctx: ConversionContext): boolean;
  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate>;
}
