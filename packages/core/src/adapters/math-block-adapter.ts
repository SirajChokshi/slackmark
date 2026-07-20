import type { RootContent } from "mdast";

import type { Block, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Display math → preformatted TeX (renderer path is phase 2).
 */
export class MathBlockAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "math";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const value = "value" in node && typeof node.value === "string" ? node.value : "";
    return [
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
    reason: "No math renderer configured; emitting TeX source",
    path: ctx.path,
  });
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_preformatted",
        elements: [{ type: "text", text: value.length > 0 ? value : " " }],
        border: 0,
        language: withLang ? "latex" : undefined,
      },
    ],
  };
}
