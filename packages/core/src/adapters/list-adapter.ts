import type { List, ListItem, PhrasingContent, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";

import type { Block, RichTextBlock, RichTextList, RichTextSection } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RICH_TEXT_LIST_INDENT_MAX } from "../constants.js";

import { emitPhrasing } from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Non-task lists → rich_text_list with sibling-indent nesting.
 */
export class ListAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    if (node.type !== "list") {
      return false;
    }
    return !isTaskList(node);
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const list = node as List;
    return [
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          const elements = emitListTree(list, 0, ctx);
          const block: RichTextBlock = { type: "rich_text", elements };
          return [block];
        },
      },
    ];
  }
}

export function isTaskList(list: List): boolean {
  return list.children.some((item) => item.checked === true || item.checked === false);
}

function emitListTree(list: List, indent: number, ctx: ConversionContext): Array<RichTextList> {
  let effectiveIndent = indent;
  if (effectiveIndent > RICH_TEXT_LIST_INDENT_MAX) {
    ctx.degradations.add({
      nodeType: "list",
      from: `indent:${String(effectiveIndent)}`,
      to: `indent:${String(RICH_TEXT_LIST_INDENT_MAX)}`,
      reason: "List indent clamped at 6",
      path: ctx.path,
    });
    effectiveIndent = RICH_TEXT_LIST_INDENT_MAX;
  }

  const sections: RichTextSection[] = [];
  const nested: RichTextList[] = [];

  for (const item of list.children) {
    const { section, childLists } = emitListItem(item, ctx);
    sections.push(section);
    for (const child of childLists) {
      nested.push(...emitListTree(child, effectiveIndent + 1, ctx));
    }
  }

  const primary: RichTextList = {
    type: "rich_text_list",
    style: list.ordered === true ? "ordered" : "bullet",
    elements:
      sections.length > 0
        ? sections
        : [{ type: "rich_text_section", elements: [{ type: "text", text: " " }] }],
    indent: effectiveIndent,
    offset:
      list.ordered === true && list.start !== null && list.start !== undefined && list.start > 1
        ? list.start - 1
        : undefined,
  };

  return [primary, ...nested];
}

function emitListItem(
  item: ListItem,
  ctx: ConversionContext,
): { section: RichTextSection; childLists: List[] } {
  const phrasing: PhrasingContent[] = [];
  const childLists: List[] = [];
  let sawBlock = false;

  for (const child of item.children) {
    if (child.type === "paragraph") {
      if (sawBlock) {
        phrasing.push({ type: "text", value: "\n" });
      }
      phrasing.push(...child.children);
      sawBlock = true;
    } else if (child.type === "list") {
      childLists.push(child);
    } else {
      ctx.degradations.add({
        nodeType: "listItem",
        from: child.type,
        to: "text",
        reason: "Block child of list item flattened into text",
        path: ctx.path,
      });
      const text = toString(child);
      if (text.length > 0) {
        phrasing.push({ type: "text", value: text });
      }
      sawBlock = true;
    }
  }

  const inline = emitPhrasing(phrasing, ctx);
  return {
    section: {
      type: "rich_text_section",
      elements: inline.elements.length > 0 ? inline.elements : [{ type: "text", text: " " }],
    },
    childLists,
  };
}
