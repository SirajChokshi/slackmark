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
    const depth = heading.depth;
    const plain = headingHeaderText(heading.children, ctx);
    const unsupportedInline =
      phrasingNeedsMentionResolution(heading.children, ctx) ||
      heading.children.some(
        (child) =>
          child.type === "link" ||
          child.type === "linkReference" ||
          child.type === "inlineCode" ||
          child.type === "inlineMath" ||
          child.type === "strong" ||
          child.type === "emphasis" ||
          child.type === "delete" ||
          child.type === "image" ||
          child.type === "imageReference" ||
          child.type === "html",
      );

    if (depth <= HEADER_LEVEL_MAX && plain.length <= HEADER_TEXT_MAX_CHARS && !unsupportedInline) {
      const level: HeaderBlock["level"] =
        depth === 1 || depth === 2 || depth === 3 || depth === 4 ? depth : undefined;
      return [
        {
          requires: ["headerLevel"],
          budget: { blocks: 1 },
          emit: (): ReadonlyArray<Block> => emitPlainHeader(plain, level),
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
            return emitPlainHeader(plain, undefined);
          },
        },
      ];
    }

    const from = depth > HEADER_LEVEL_MAX ? `header.h${String(depth)}` : "header";
    const reason =
      depth > HEADER_LEVEL_MAX
        ? `Heading level ${String(depth)} exceeds max ${String(HEADER_LEVEL_MAX)}`
        : plain.length > HEADER_TEXT_MAX_CHARS
          ? "Heading exceeds 150 plain chars"
          : "Heading contains inline content unsupported by header (styles, links, images, or mentions)";
    const hoistCount = countHoistableImages(heading.children, ctx);
    const candidates: Candidate[] = [
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> =>
          emitRichHeading(heading, emitCtx, true, from, reason),
      },
    ];
    if (hoistCount > 0) {
      candidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "heading",
            from: "rich_text+images",
            to: "rich_text",
            reason: "Budget exhausted for hoisted heading images; emitting text only",
            path: emitCtx.path,
          });
          return emitRichHeading(heading, emitCtx, false, from, reason);
        },
      });
    }
    return candidates;
  }
}

/**
 * Header plain_text has no footnote element. Substitute the same `[n]` /
 * `[^id]` marker rich_text uses; mdast-util-to-string drops footnoteReference.
 */
function headingHeaderText(nodes: Heading["children"], ctx: ConversionContext): string {
  const parts: string[] = [];
  for (const node of nodes) {
    if (node.type === "footnoteReference") {
      const number = ctx.footnoteNumbers.get(node.identifier);
      parts.push(
        number === undefined ? `[^${node.label ?? node.identifier}]` : `[${String(number)}]`,
      );
      continue;
    }
    parts.push(phrasingToPlain([node]));
  }
  return parts.join("");
}

function emitPlainHeader(plain: string, level: HeaderBlock["level"]): ReadonlyArray<Block> {
  const block: HeaderBlock = {
    type: "header",
    text: { type: "plain_text", text: plain.length > 0 ? plain : " " },
    level,
  };
  return [block];
}

function emitRichHeading(
  heading: Heading,
  ctx: ConversionContext,
  hoistImages: boolean,
  from: string,
  reason: string,
): ReadonlyArray<Block> {
  ctx.degradations.add({
    nodeType: "heading",
    from,
    to: "rich_text.bold",
    reason,
    path: ctx.path,
  });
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
  if (!hoistImages) {
    return [rich];
  }
  const blocks: Block[] = [rich];
  for (const image of inline.hoistedImages) {
    blocks.push(hoistedImageBlock(image, ctx));
  }
  return blocks;
}
