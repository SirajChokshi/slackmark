import type { Code, RootContent } from "mdast";

import type { Block, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Plain code fences → rich_text_preformatted (+language when flagged).
 * Mermaid/math dialects are handled by more specific adapters that match first.
 */
export class CodeFenceAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "code";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const code = node as Code;
    const hasLang = code.lang !== null && code.lang !== undefined && code.lang.length > 0;
    return [
      {
        requires: ["preformattedLanguage"],
        budget: { blocks: 1 },
        emit: (): ReadonlyArray<Block> => [preformatted(code, true)],
      },
      {
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          if (hasLang) {
            emitCtx.degradations.add({
              nodeType: "code",
              from: "preformatted.language",
              to: "preformatted",
              reason: "preformattedLanguage capability unavailable; omitting language",
              path: emitCtx.path,
            });
          }
          return [preformatted(code, false)];
        },
      },
    ];
  }
}

function preformatted(code: Code, withLang: boolean): RichTextBlock {
  const language =
    withLang && code.lang !== null && code.lang !== undefined && code.lang.length > 0
      ? code.lang.toLowerCase()
      : undefined;
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_preformatted",
        elements: [{ type: "text", text: code.value.length > 0 ? code.value : " " }],
        border: 0,
        language,
      },
    ],
  };
}
