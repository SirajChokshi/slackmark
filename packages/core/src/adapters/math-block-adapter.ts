import type { RootContent } from "mdast";

import type { Block, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import { preformattedRichText } from "./inline.js";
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
        requires: ["preformattedLanguage"],
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          return [preformattedMath(value, true, ctx)];
        },
      },
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          ctx.degradations.add({
            nodeType: "math",
            from: "preformatted.language",
            to: "preformatted",
            reason: "preformattedLanguage capability unavailable; omitting language",
            path: ctx.path,
          });
          return [preformattedMath(value, false, ctx)];
        },
      },
    ];
  }
}

function preformattedMath(value: string, withLang: boolean, ctx: ConversionContext): RichTextBlock {
  ctx.degradations.add({
    nodeType: "math",
    from: "math",
    to: "rich_text_preformatted",
    reason: "Math is emitted as preformatted/code text",
    path: ctx.path,
  });
  return preformattedRichText(value, withLang ? "latex" : undefined);
}
