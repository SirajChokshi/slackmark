import type { RootContent } from "mdast";

import type { Block } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Consumes definition / yaml / toml nodes without emitting blocks.
 */
export class SkipAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    const t = node.type as string;
    return t === "definition" || t === "yaml" || t === "toml" || t === "footnoteDefinition";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    return [
      {
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          const t = node.type as string;
          if (t === "yaml" || t === "toml") {
            ctx.degradations.add({
              nodeType: t,
              from: "frontmatter",
              to: "skip",
              reason: "Frontmatter skipped by default",
              path: ctx.path,
            });
          }
          return [];
        },
      },
    ];
  }
}
