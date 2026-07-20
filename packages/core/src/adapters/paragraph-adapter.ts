import type { Paragraph, RootContent } from "mdast";

import type { Block, ImageBlock, RichTextBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_ALT_MAX_CHARS } from "../constants.js";

import { emitPhrasing, isPublicImageUrl } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Paragraph → rich_text_section (coalesced later by assembler).
 */
export class ParagraphAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const paragraph = node as Paragraph;
    return [
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          // Lone image paragraph → image block
          if (paragraph.children.length === 1 && paragraph.children[0]?.type === "image") {
            const img = paragraph.children[0];
            if (isPublicImageUrl(img.url)) {
              const alt = (img.alt ?? "image").slice(0, IMAGE_ALT_MAX_CHARS);
              const block: ImageBlock = {
                type: "image",
                image_url: img.url,
                alt_text: alt.length > 0 ? alt : "image",
                title:
                  img.title !== null && img.title !== undefined && img.title.length > 0
                    ? { type: "plain_text", text: img.title.slice(0, IMAGE_ALT_MAX_CHARS) }
                    : undefined,
              };
              return [block];
            }
            ctx.degradations.add({
              nodeType: "image",
              from: "image",
              to: "section.link",
              reason: "Non-public or invalid image URL",
              path: ctx.path,
            });
            return [
              {
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `<${img.url}|${img.alt ?? img.url}>`,
                },
              },
            ];
          }

          const inline = emitPhrasing(paragraph.children, ctx);
          const blocks: Block[] = [];
          const rich: RichTextBlock = {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements:
                  inline.elements.length > 0 ? inline.elements : [{ type: "text", text: " " }],
              },
            ],
          };
          blocks.push(rich);
          for (const h of inline.hoistedImages) {
            blocks.push({
              type: "image",
              image_url: h.url,
              alt_text: (h.alt.length > 0 ? h.alt : "image").slice(0, IMAGE_ALT_MAX_CHARS),
              title:
                h.title !== undefined && h.title.length > 0
                  ? { type: "plain_text", text: h.title.slice(0, IMAGE_ALT_MAX_CHARS) }
                  : undefined,
            });
          }
          return blocks;
        },
      },
    ];
  }
}
