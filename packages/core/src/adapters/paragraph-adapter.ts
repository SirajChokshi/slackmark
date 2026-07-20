import type { Paragraph, RootContent } from "mdast";

import type { Block, ImageBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { SECTION_TEXT_MAX_CHARS } from "../constants.js";

import { clampImageText, countHoistableImages, emitPhrasing, isPublicImageUrl } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Paragraph → rich_text_section (coalesced later by assembler).
 */
export class ParagraphAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const paragraph = node as Paragraph;
    const loneImage =
      paragraph.children.length === 1 && paragraph.children[0]?.type === "image"
        ? paragraph.children[0]
        : undefined;
    const hoistCount = loneImage !== undefined ? 0 : countHoistableImages(paragraph.children, ctx);

    const candidates: Candidate[] = [
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          return emitParagraph(paragraph, emitCtx, loneImage, true);
        },
      },
    ];
    if (hoistCount > 0) {
      candidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "paragraph",
            from: "rich_text+images",
            to: "rich_text",
            reason: "Budget exhausted for hoisted paragraph images; emitting text only",
            path: emitCtx.path,
          });
          return emitParagraph(paragraph, emitCtx, loneImage, false);
        },
      });
    }
    return candidates;
  }
}

function emitParagraph(
  paragraph: Paragraph,
  emitCtx: ConversionContext,
  loneImage: Paragraph["children"][number] | undefined,
  hoistImages: boolean,
): ReadonlyArray<Block> {
  // Lone image paragraph → image block
  if (loneImage !== undefined && loneImage.type === "image") {
    const img = loneImage;
    if (isPublicImageUrl(img.url)) {
      const altRaw = img.alt ?? "image";
      const alt = clampImageText(altRaw.length > 0 ? altRaw : "image", emitCtx, "alt_text");
      const block: ImageBlock = {
        type: "image",
        image_url: img.url,
        alt_text: alt,
        title:
          img.title !== null && img.title !== undefined && img.title.length > 0
            ? {
                type: "plain_text",
                text: clampImageText(img.title, emitCtx, "title"),
              }
            : undefined,
      };
      return [block];
    }
    emitCtx.degradations.add({
      nodeType: "image",
      from: "image",
      to: "section.link",
      reason: "Non-public or invalid image URL",
      path: emitCtx.path,
    });
    const linkText = `<${img.url}|${img.alt ?? img.url}>`;
    return [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: clampSectionText(linkText, emitCtx),
        },
      },
    ];
  }

  const inline = emitPhrasing(paragraph.children, emitCtx);
  const blocks: Block[] = [];
  const rich: RichTextBlock = {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: inline.elements.length > 0 ? inline.elements : [{ type: "text", text: " " }],
      },
    ],
  };
  blocks.push(rich);
  if (!hoistImages) {
    return blocks;
  }
  for (const h of inline.hoistedImages) {
    blocks.push({
      type: "image",
      image_url: h.url,
      alt_text: clampImageText(h.alt.length > 0 ? h.alt : "image", emitCtx, "alt_text"),
      title:
        h.title !== undefined && h.title.length > 0
          ? { type: "plain_text", text: clampImageText(h.title, emitCtx, "title") }
          : undefined,
    });
  }
  return blocks;
}

function clampSectionText(text: string, ctx: ConversionContext): string {
  if (text.length <= SECTION_TEXT_MAX_CHARS) {
    return text;
  }
  ctx.degradations.add({
    nodeType: "section",
    from: `${String(text.length)} chars`,
    to: `${String(SECTION_TEXT_MAX_CHARS)} chars`,
    reason: "Section text truncated to 3000 chars",
    path: ctx.path,
  });
  return text.slice(0, SECTION_TEXT_MAX_CHARS);
}
