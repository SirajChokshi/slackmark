import type { Heading, RootContent } from "mdast";

import type { Block, HeaderBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { HEADER_LEVEL_MAX, HEADER_TEXT_MAX_CHARS } from "../constants.js";

import {
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  phrasingNeedsMentionResolution,
  phrasingToPlain,
} from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Headings 1–4 → header (+level); 5–6 / overflow → bold rich_text.
 */
export class HeadingAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "heading";
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const heading = node as Heading;
    const hoistCount = countHoistableImages(heading.children, ctx);
    const needsRich = headingNeedsRichText(heading, ctx);

    if (!needsRich) {
      return [
        {
          requires: ["headerLevel"],
          budget: { blocks: 1 },
          emit: (): ReadonlyArray<Block> => {
            return emitPlainHeader(heading, true);
          },
        },
        {
          budget: { blocks: 1 },
          emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
            emitCtx.degradations.add({
              nodeType: "heading",
              from: "header.level",
              to: "header",
              reason: "headerLevel capability unavailable; omitting level",
              path: emitCtx.path,
            });
            return emitPlainHeader(heading, false);
          },
        },
      ];
    }

    const richCandidates: Candidate[] = [
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          return emitRichHeading(heading, emitCtx, true);
        },
      },
    ];
    if (hoistCount > 0) {
      richCandidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "heading",
            from: "rich_text+images",
            to: "rich_text",
            reason: "Budget exhausted for hoisted heading images; emitting text only",
            path: emitCtx.path,
          });
          return emitRichHeading(heading, emitCtx, false);
        },
      });
    }
    return richCandidates;
  }
}

function headingNeedsRichText(heading: Heading, ctx: ConversionContext): boolean {
  if (heading.depth > HEADER_LEVEL_MAX) {
    return true;
  }
  const plain = phrasingToPlain(heading.children);
  if (plain.length > HEADER_TEXT_MAX_CHARS) {
    return true;
  }
  if (phrasingNeedsMentionResolution(heading.children, ctx)) {
    return true;
  }
  return heading.children.some(
    (c) =>
      c.type === "link" ||
      c.type === "inlineCode" ||
      c.type === "strong" ||
      c.type === "emphasis" ||
      c.type === "delete" ||
      c.type === "image" ||
      c.type === "imageReference" ||
      c.type === "html",
  );
}

function emitPlainHeader(heading: Heading, withLevel: boolean): ReadonlyArray<Block> {
  const plain = phrasingToPlain(heading.children);
  const block: HeaderBlock = {
    type: "header",
    text: { type: "plain_text", text: plain.length > 0 ? plain : " " },
    level: withLevel ? headerLevelOf(heading.depth) : undefined,
  };
  return [block];
}

/**
 * Narrows mdast depth (1–6) to Slack's header domain (1–4, `HEADER_LEVEL_MAX`).
 * Only reachable for depth ≤ 4: deeper headings take the rich_text path.
 */
function headerLevelOf(depth: Heading["depth"]): HeaderBlock["level"] {
  return depth === 1 || depth === 2 || depth === 3 || depth === 4 ? depth : undefined;
}

function emitRichHeading(
  heading: Heading,
  ctx: ConversionContext,
  hoistImages: boolean,
): ReadonlyArray<Block> {
  const plain = phrasingToPlain(heading.children);
  const depth = heading.depth;
  if (depth > HEADER_LEVEL_MAX) {
    ctx.degradations.add({
      nodeType: "heading",
      from: `header.h${String(depth)}`,
      to: "rich_text.bold",
      reason: `Heading level ${String(depth)} exceeds max ${String(HEADER_LEVEL_MAX)}`,
      path: ctx.path,
    });
  } else if (plain.length > HEADER_TEXT_MAX_CHARS) {
    ctx.degradations.add({
      nodeType: "heading",
      from: "header",
      to: "rich_text.bold",
      reason: "Heading exceeds 150 plain chars",
      path: ctx.path,
    });
  } else {
    ctx.degradations.add({
      nodeType: "heading",
      from: "header",
      to: "rich_text.bold",
      reason:
        "Heading contains inline content unsupported by header (styles, links, images, or mentions)",
      path: ctx.path,
    });
  }

  const inline = emitPhrasing(heading.children, ctx, { bold: true });
  const rich: RichTextBlock = {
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
  const blocks: Block[] = [rich];
  if (!hoistImages) {
    return blocks;
  }
  for (const h of inline.hoistedImages) {
    blocks.push(hoistedImageBlock(h, ctx));
  }
  return blocks;
}
