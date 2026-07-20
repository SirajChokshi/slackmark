import type { Html, RootContent } from "mdast";

import type { Block, ContainerBlock, SectionBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { CONTAINER_CHILDREN_MAX, CONTAINER_TITLE_MAX_CHARS } from "../constants.js";

import type { Candidate, NodeAdapter } from "./node-adapter.js";

const DETAILS_RE =
  /<details\b[^>]{0,200}>\s*<summary\b[^>]{0,200}>([\s\S]{0,500}?)<\/summary>([\s\S]{0,8000}?)<\/details>/i;

/**
 * Block HTML — details/summary → container; else strip+warn.
 */
export class HtmlBlockAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "html";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const html = node as Html;
    const details = DETAILS_RE.exec(html.value);
    if (details !== null) {
      const title = stripTags(details[1] ?? "Details").trim();
      const body = stripTags(details[2] ?? "").trim();
      return [
        {
          requires: ["containerBlock"],
          budget: { blocks: 1 },
          emit: (_ctx: ConversionContext): ReadonlyArray<Block> => {
            const child: SectionBlock = {
              type: "section",
              text: {
                type: "mrkdwn",
                text: body.length > 0 ? body.slice(0, 3000) : " ",
              },
            };
            const block: ContainerBlock = {
              type: "container",
              title: {
                type: "plain_text",
                text: (title.length > 0 ? title : "Details").slice(0, CONTAINER_TITLE_MAX_CHARS),
              },
              child_blocks: [child].slice(0, CONTAINER_CHILDREN_MAX),
              is_collapsible: true,
            };
            return [block];
          },
        },
        {
          budget: { blocks: 1 },
          emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
            ctx.degradations.add({
              nodeType: "html.details",
              from: "container",
              to: "section",
              reason: "containerBlock unavailable",
              path: ctx.path,
            });
            return [
              {
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `*${title}*\n${body}`.slice(0, 3000),
                },
              },
            ];
          },
        },
      ];
    }

    return [
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          ctx.degradations.add({
            nodeType: "html",
            from: "html",
            to: "section",
            reason: "Unsupported block HTML stripped to text",
            path: ctx.path,
          });
          const text = stripTags(html.value).trim();
          if (text.length === 0) {
            return [];
          }
          return [
            {
              type: "section",
              text: { type: "mrkdwn", text: text.slice(0, 3000) },
            },
          ];
        },
      },
    ];
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]{0,200}>/g, "");
}
