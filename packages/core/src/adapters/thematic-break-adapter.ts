import type { RootContent } from "mdast";

import type { Block } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * thematicBreak → divider.
 */
export class ThematicBreakAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "thematicBreak";
  }

  plan(_node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    return [
      {
        budget: { blocks: 1 },
        emit: (_ctx: ConversionContext): ReadonlyArray<Block> => [{ type: "divider" }],
      },
    ];
  }
}
