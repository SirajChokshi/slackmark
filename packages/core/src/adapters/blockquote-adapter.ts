import type { Blockquote, RootContent } from "mdast";

import type { Block, RichTextBlock, RichTextInline } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

import {
  blockToPlainText,
  collectFlattenedUrls,
  type FlattenedUrl,
} from "./block-to-plain-text.js";
import { emitPhrasing } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

const ADMONITION_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i;

const ADMONITION_META = {
  NOTE: { emoji: "📝", title: "Note" },
  TIP: { emoji: "💡", title: "Tip" },
  IMPORTANT: { emoji: "❗", title: "Important" },
  WARNING: { emoji: "⚠️", title: "Warning" },
  CAUTION: { emoji: "🚫", title: "Caution" },
} as const;

/**
 * Blockquotes → rich_text_quote; GitHub admonitions get styled first line.
 */
export class BlockquoteAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "blockquote";
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const quote = node as Blockquote;
    return [
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          const elements = flattenQuote(quote, ctx);
          const block: RichTextBlock = {
            type: "rich_text",
            elements: [{ type: "rich_text_quote", elements, border: 0 }],
          };
          return [block];
        },
      },
    ];
  }
}

function flattenQuote(quote: Blockquote, ctx: ConversionContext): RichTextInline[] {
  const parts: RichTextInline[] = [];
  let first = true;

  for (const child of quote.children) {
    if (child.type === "paragraph") {
      let children = child.children;
      if (first && children[0]?.type === "text") {
        const textNode = children[0];
        const m = ADMONITION_RE.exec(textNode.value);
        if (m !== null) {
          const kind = (m[1] ?? "NOTE").toUpperCase() as keyof typeof ADMONITION_META;
          const meta = ADMONITION_META[kind];
          parts.push({
            type: "text",
            text: `${meta.emoji}${meta.title}\n`,
            style: { bold: true },
          });
          const rest = textNode.value.slice(m[0].length);
          children = [
            ...(rest.length > 0 ? [{ ...textNode, value: rest }] : []),
            ...children.slice(1),
          ];
        }
      }
      first = false;
      const inline = emitPhrasing(children, ctx);
      if (parts.length > 0 && inline.elements.length > 0) {
        parts.push({ type: "text", text: "\n" });
      }
      parts.push(...inline.elements);
    } else if (child.type === "list") {
      ctx.degradations.add({
        nodeType: "blockquote",
        from: "list",
        to: "bullet_lines",
        reason: "Nested list inside blockquote flattened",
        path: ctx.path,
      });
      flagFlattenedUrls(child, ctx);
      if (parts.length > 0) parts.push({ type: "text", text: "\n" });
      for (const item of child.children) {
        parts.push({ type: "text", text: `• ${blockToPlainText(item)}\n` });
      }
    } else if (child.type === "code") {
      ctx.degradations.add({
        nodeType: "blockquote",
        from: "code",
        to: "text",
        reason: "Nested code inside blockquote flattened to text",
        path: ctx.path,
      });
      if (parts.length > 0) parts.push({ type: "text", text: "\n" });
      parts.push({ type: "text", text: child.value, style: { code: true } });
    } else {
      ctx.degradations.add({
        nodeType: "blockquote",
        from: child.type,
        to: "text",
        reason: "Nested block inside blockquote flattened",
        path: ctx.path,
      });
      flagFlattenedUrls(child, ctx);
      if (parts.length > 0) parts.push({ type: "text", text: "\n" });
      parts.push({ type: "text", text: blockToPlainText(child) });
    }
  }

  return parts.length > 0 ? parts : [{ type: "text", text: " " }];
}

/** Flattening keeps labels and alt text only; every dropped URL gets a record. */
function flagFlattenedUrls(node: RootContent, ctx: ConversionContext): void {
  const dropped: FlattenedUrl[] = [];
  collectFlattenedUrls(node, dropped, ctx.definitions);
  for (const { nodeType, url } of dropped) {
    ctx.degradations.add({
      nodeType,
      from: url,
      to: "label_only",
      reason: "Block flattened into quote text; URL dropped",
      path: ctx.path,
    });
  }
}
