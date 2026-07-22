import type { List, ListItem, PhrasingContent, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";

import type { Block, RichTextBlock, RichTextList, RichTextSection } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RICH_TEXT_LIST_INDENT_MAX } from "../constants.js";

import {
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  type HoistedImage,
} from "./inline.js";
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

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const list = node as List;
    const hoistCount = countHoistableImagesInList(list, ctx);
    const candidates: Candidate[] = [
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          return emitListBlocks(list, emitCtx, true);
        },
      },
    ];
    if (hoistCount > 0) {
      candidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          emitCtx.degradations.add({
            nodeType: "list",
            from: "rich_text+images",
            to: "rich_text",
            reason: "Budget exhausted for hoisted list images; emitting text only",
            path: emitCtx.path,
          });
          return emitListBlocks(list, emitCtx, false);
        },
      });
    }
    return candidates;
  }
}

function emitListBlocks(
  list: List,
  emitCtx: ConversionContext,
  hoistImages: boolean,
): ReadonlyArray<Block> {
  const { elements, hoistedImages } = emitListTree(list, 0, emitCtx);
  const block: RichTextBlock = { type: "rich_text", elements };
  const blocks: Block[] = [block];
  if (!hoistImages) {
    return blocks;
  }
  for (const h of hoistedImages) {
    blocks.push(hoistedImageBlock(h, emitCtx));
  }
  return blocks;
}

export function isTaskList(list: List): boolean {
  return list.children.some((item) => item.checked === true || item.checked === false);
}

function countHoistableImagesInList(list: List, ctx: ConversionContext): number {
  let count = 0;
  for (const item of list.children) {
    count += countHoistableImages(collectListItemPhrasing(item), ctx);
    for (const child of item.children) {
      if (child.type === "list") {
        count += countHoistableImagesInList(child, ctx);
      }
    }
  }
  return count;
}

function emitListTree(
  list: List,
  indent: number,
  ctx: ConversionContext,
): { elements: Array<RichTextList>; hoistedImages: HoistedImage[] } {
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

  const style = list.ordered === true ? "ordered" : "bullet";
  const baseOffset =
    list.ordered === true && list.start !== null && list.start !== undefined && list.start > 1
      ? list.start - 1
      : 0;

  const elements: RichTextList[] = [];
  const hoistedImages: HoistedImage[] = [];
  // Slack represents nesting as sibling rich_text_list elements in document
  // order: a sublist must directly follow its parent item, so items accumulate
  // into runs that flush before each nested list. Ordered continuation runs
  // carry an offset so numbering resumes where the previous run stopped.
  let run: RichTextSection[] = [];
  let emittedItems = 0;

  const flushRun = (): void => {
    if (run.length === 0) {
      return;
    }
    const offset = baseOffset + emittedItems;
    elements.push({
      type: "rich_text_list",
      style,
      elements: run,
      indent: effectiveIndent,
      offset: style === "ordered" && offset > 0 ? offset : undefined,
    });
    emittedItems += run.length;
    run = [];
  };

  for (const item of list.children) {
    const { section, childLists, hoistedImages: itemImages } = emitListItem(item, ctx);
    run.push(section);
    hoistedImages.push(...itemImages);
    if (childLists.length > 0) {
      flushRun();
      for (const child of childLists) {
        const nestedResult = emitListTree(child, effectiveIndent + 1, ctx);
        elements.push(...nestedResult.elements);
        hoistedImages.push(...nestedResult.hoistedImages);
      }
    }
  }
  flushRun();

  if (elements.length === 0) {
    elements.push({
      type: "rich_text_list",
      style,
      elements: [{ type: "rich_text_section", elements: [{ type: "text", text: " " }] }],
      indent: effectiveIndent,
      offset: undefined,
    });
  }

  return { elements, hoistedImages };
}

/** Phrasing content of a list item for hoist counting — no degradations emitted. */
function collectListItemPhrasing(item: ListItem): PhrasingContent[] {
  const phrasing: PhrasingContent[] = [];
  let sawBlock = false;

  for (const child of item.children) {
    if (child.type === "paragraph") {
      if (sawBlock) {
        phrasing.push({ type: "text", value: "\n" });
      }
      phrasing.push(...child.children);
      sawBlock = true;
    } else if (child.type !== "list") {
      sawBlock = true;
    }
  }
  return phrasing;
}

function emitListItem(
  item: ListItem,
  ctx: ConversionContext,
): { section: RichTextSection; childLists: List[]; hoistedImages: HoistedImage[] } {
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
    hoistedImages: [...inline.hoistedImages],
  };
}
