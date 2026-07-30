import type { Paragraph, RootContent } from "mdast";

import type { Block, ImageBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import {
  clampImageText,
  clampSectionText,
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  isPublicImageUrl,
} from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { isValidLinkUrl } from "./slack-labeled-link.js";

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
    // mrkdwn <url|label> links share the rich text link URL rules; a relative
    // or non-http(s) URL renders as literal "<…|…>" garbage, so degrade those
    // to plain text with the URL preserved as a suffix.
    const linkable = isValidLinkUrl(img.url);
    emitCtx.degradations.add({
      nodeType: "image",
      from: "image",
      to: linkable ? "section.link" : "section.text",
      reason: "Non-public or invalid image URL",
      path: emitCtx.path,
    });
    const alt = img.alt ?? "";
    const label = alt.length > 0 ? alt : img.url.length > 0 ? img.url : "image";
    const fallbackText = linkable
      ? `<${img.url}|${label}>`
      : img.url.length > 0 && img.url !== label
        ? `${label} (${img.url})`
        : label;
    return [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: clampSectionText(fallbackText, emitCtx, "section"),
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
    blocks.push(hoistedImageBlock(h, emitCtx));
  }
  return blocks;
}
