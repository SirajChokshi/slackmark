import type { Code, RootContent } from "mdast";

import type { Block, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import { preformattedRichText } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { tryRenderImage } from "./try-render-image.js";

/**
 * Code fences → configured image renderer / rich_text_preformatted.
 * Mermaid/math dialects are handled by more specific adapters that match first.
 */
export class CodeFenceAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "code";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const code = node as Code;
    const hasLang = code.lang !== null && code.lang !== undefined && code.lang.length > 0;
    const language = hasLang ? (code.lang ?? "").trim().toLowerCase() : "";
    return [
      {
        budget: { blocks: 1 },
        emit: async (ctx: ConversionContext): Promise<ReadonlyArray<Block>> => {
          const rendered = await tryRenderImage(
            {
              lang: language,
              source: code.value,
              altText: `${language.length > 0 ? language : "code"} diagram`,
            },
            "code",
            ctx,
          );
          return rendered === undefined ? [] : [rendered];
        },
      },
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
  return preformattedRichText(code.value, language);
}
