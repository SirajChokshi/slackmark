import type { List, ListItem, PhrasingContent, RootContent } from "mdast";

import type {
  Block,
  RichTextBlock,
  RichTextElement,
  RichTextList,
  RichTextSection,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RICH_TEXT_LIST_INDENT_MAX } from "../constants.js";

import {
  blockToPlainText,
  collectFlattenedUrls,
  type FlattenedUrl,
} from "./block-to-plain-text.js";
import {
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  type HoistedImage,
} from "./inline.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { expandDirectChildren, isFaithfulOrderedList } from "./numbered-labels.js";

/**
 * Non-task lists → rich_text_list with sibling-indent nesting.
 */
export class ListAdapter implements NodeAdapter {
  match(node: RootContent, ctx: ConversionContext): boolean {
    if (node.type !== "list") {
      return false;
    }
    return !isTaskList(node, ctx.source);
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
  const { elements, hoistedImages } = isFaithfulOrderedList(list, emitCtx.source)
    ? emitListTree(list, 0, emitCtx)
    : emitUnfaithfulList(list, emitCtx);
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

function emitUnfaithfulList(
  list: List,
  ctx: ConversionContext,
): { elements: RichTextElement[]; hoistedImages: HoistedImage[] } {
  const { section, childLists, hoistedImages } = emitListItem(
    { type: "listItem", children: expandDirectChildren([list], ctx.source) },
    ctx,
  );
  const elements: RichTextElement[] = [section];
  for (const child of childLists) {
    const nested = emitListTree(child, 0, ctx);
    elements.push(...nested.elements);
    hoistedImages.push(...nested.hoistedImages);
  }
  return { elements, hoistedImages };
}

export function isTaskList(list: List, markdown = ""): boolean {
  return (
    list.children.some((item) => item.checked === true || item.checked === false) &&
    isFaithfulOrderedList(list, markdown)
  );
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

  const ordered = list.ordered === true;
  const startOffset =
    ordered && list.start !== null && list.start !== undefined && list.start > 1
      ? list.start - 1
      : 0;

  // Slack nests a higher-indent rich_text_list under the *last* item of the
  // preceding same-indent chunk (see Block Kit rich_text examples). Keep
  // nest-free siblings in the buffer and flush only when an item has children
  // so that item is last in its chunk; ordered continuation chunks carry an
  // offset so numbering resumes where it left off.
  const out: RichTextList[] = [];
  const hoistedImages: HoistedImage[] = [];
  let pendingSections: RichTextSection[] = [];

  const flush = (lastIndex: number): void => {
    if (pendingSections.length === 0) {
      return;
    }
    const chunkStartIndex = lastIndex - pendingSections.length + 1;
    const offset = startOffset + chunkStartIndex;
    out.push({
      type: "rich_text_list",
      style: ordered ? "ordered" : "bullet",
      elements: pendingSections,
      indent: effectiveIndent,
      offset: ordered && offset > 0 ? offset : undefined,
    });
    pendingSections = [];
  };

  for (const [index, item] of list.children.entries()) {
    const { section, childLists, hoistedImages: itemImages } = emitListItem(item, ctx);
    pendingSections.push(section);
    hoistedImages.push(...itemImages);
    if (childLists.length === 0) {
      continue;
    }
    flush(index);
    for (const child of childLists) {
      const nestedResult = emitListTree(child, effectiveIndent + 1, ctx);
      out.push(...nestedResult.elements);
      hoistedImages.push(...nestedResult.hoistedImages);
    }
  }
  flush(list.children.length - 1);

  if (out.length === 0) {
    out.push({
      type: "rich_text_list",
      style: ordered ? "ordered" : "bullet",
      elements: [{ type: "rich_text_section", elements: [{ type: "text", text: " " }] }],
      indent: effectiveIndent,
      offset: undefined,
    });
  }

  return { elements: out, hoistedImages };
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

  for (const child of expandDirectChildren(item.children, ctx.source, item.position?.start.line)) {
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
      const dropped: FlattenedUrl[] = [];
      collectFlattenedUrls(child, dropped, ctx.definitions);
      for (const { nodeType, url } of dropped) {
        ctx.degradations.add({
          nodeType,
          from: url,
          to: "label_only",
          reason: "Block flattened into list item text; URL dropped",
          path: ctx.path,
        });
      }
      const text = blockToPlainText(child);
      if (text.length > 0) {
        if (sawBlock) {
          phrasing.push({ type: "text", value: "\n" });
        }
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
