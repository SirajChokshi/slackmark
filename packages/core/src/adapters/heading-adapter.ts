import type { Heading, RootContent } from "mdast";

import type { Block, HeaderBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { HEADER_LEVEL_MAX, HEADER_TEXT_MAX_CHARS } from "../constants.js";

import { emitPhrasing, phrasingToPlain } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Headings 1–4 → header (+level); 5–6 / overflow → bold rich_text.
 */
export class HeadingAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "heading";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const heading = node as Heading;
    return [
      {
        requires: ["headerLevel"],
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          return emitHeading(heading, ctx, true);
        },
      },
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          return emitHeading(heading, ctx, false);
        },
      },
    ];
  }
}

function emitHeading(
  heading: Heading,
  ctx: ConversionContext,
  withLevel: boolean,
): ReadonlyArray<Block> {
  const plain = phrasingToPlain(heading.children);
  const hasStyled = heading.children.some(
    (c) =>
      c.type === "link" ||
      c.type === "inlineCode" ||
      c.type === "strong" ||
      c.type === "emphasis" ||
      c.type === "delete",
  );
  const depth = heading.depth;

  if (depth > HEADER_LEVEL_MAX || plain.length > HEADER_TEXT_MAX_CHARS || hasStyled) {
    if (depth > HEADER_LEVEL_MAX) {
      ctx.degradations.add({
        nodeType: "heading",
        from: `header.h${String(depth)}`,
        to: "rich_text.bold",
        reason: `Heading level ${String(depth)} exceeds max ${String(HEADER_LEVEL_MAX)}`,
        path: ctx.path,
      });
    } else {
      ctx.degradations.add({
        nodeType: "heading",
        from: "header",
        to: "rich_text.bold",
        reason:
          plain.length > HEADER_TEXT_MAX_CHARS
            ? "Heading exceeds 150 plain chars"
            : "Heading contains inline styles/links unsupported by header",
        path: ctx.path,
      });
    }
    return [boldRichText(heading, ctx)];
  }

  if (!withLevel) {
    const block: HeaderBlock = {
      type: "header",
      text: { type: "plain_text", text: plain.length > 0 ? plain : " " },
    };
    return [block];
  }

  const block: HeaderBlock = {
    type: "header",
    text: { type: "plain_text", text: plain.length > 0 ? plain : " " },
    level: depth,
  };
  return [block];
}

function boldRichText(heading: Heading, ctx: ConversionContext): RichTextBlock {
  const inline = emitPhrasing(heading.children, ctx, { bold: true });
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements:
          inline.elements.length > 0
            ? inline.elements
            : [{ type: "text", text: " ", style: { bold: true } }],
      },
    ],
  };
}
