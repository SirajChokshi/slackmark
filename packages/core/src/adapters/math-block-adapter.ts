import type { RootContent } from "mdast";

import type { Block } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import { capabilityAwarePreformattedRichText } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { tryRenderImage } from "./try-render-image.js";

/**
 * Display math → configured image renderer / preformatted TeX.
 */
export class MathBlockAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "math";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const value = "value" in node && typeof node.value === "string" ? node.value : "";
    return [
      {
        budget: { blocks: 1 },
        emit: async (ctx: ConversionContext): Promise<ReadonlyArray<Block>> => {
          const rendered = await tryRenderImage(
            {
              lang: "math",
              source: value,
              altText: "display math",
            },
            "math",
            ctx,
          );
          return rendered === undefined ? [] : [rendered];
        },
      },
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          const block = capabilityAwarePreformattedRichText(value, "latex", "math", ctx);
          ctx.degradations.add({
            nodeType: "math",
            from: "math",
            to: "rich_text_preformatted",
            reason: "Math is emitted as preformatted/code text",
            path: ctx.path,
          });
          return [block];
        },
      },
    ];
  }
}
