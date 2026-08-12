import { assertNever } from "../assert-never.js";
import type {
  Block,
  ContainerBlock,
  DataTableBlock,
  RichTextBlock,
  RichTextElement,
  RichTextInline,
  RichTextLink,
  RichTextText,
  TableBlock,
  TableCell,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";

const EMPTY_TEXT_PLACEHOLDER: RichTextText = { type: "text", text: " " };

/**
 * Drop empty rich_text text/link runs before packing. Slack's schema accepts
 * `text: ""`, but empty styled quote/code (and similar) runs are not useful
 * output; omitting them is a flagged degradation, never silent.
 */
export function omitEmptyRichTextFromBlocks(
  blocks: ReadonlyArray<Block>,
  ctx: ConversionContext,
): ReadonlyArray<Block> {
  return blocks.map((block) => omitEmptyFromBlock(block, ctx));
}

function omitEmptyFromBlock(block: Block, ctx: ConversionContext): Block {
  switch (block.type) {
    case "rich_text":
      return omitEmptyFromRichTextBlock(block, ctx);
    case "table":
      return omitEmptyFromTableLike(block, ctx);
    case "data_table":
      return omitEmptyFromTableLike(block, ctx);
    case "container":
      return omitEmptyFromContainer(block, ctx);
    case "header":
    case "divider":
    case "section":
    case "image":
    case "context":
    case "markdown":
    case "data_visualization":
      return block;
    default:
      return assertNever(block);
  }
}

function omitEmptyFromTableLike(block: TableBlock, ctx: ConversionContext): TableBlock;
function omitEmptyFromTableLike(block: DataTableBlock, ctx: ConversionContext): DataTableBlock;
function omitEmptyFromTableLike(
  block: TableBlock | DataTableBlock,
  ctx: ConversionContext,
): TableBlock | DataTableBlock {
  return {
    ...block,
    rows: block.rows.map((row) => row.map((cell) => omitEmptyFromTableCell(cell, ctx))),
  };
}

function omitEmptyFromTableCell(cell: TableCell, ctx: ConversionContext): TableCell {
  if (cell.type === "rich_text") {
    return omitEmptyFromRichTextBlock(cell, ctx);
  }
  return cell;
}

function omitEmptyFromContainer(block: ContainerBlock, ctx: ConversionContext): ContainerBlock {
  const child_blocks = block.child_blocks.map((child) => omitEmptyFromContainerChild(child, ctx));
  if (block.rich_text_title === undefined) {
    return { ...block, child_blocks };
  }
  return {
    ...block,
    rich_text_title: omitEmptyFromRichTextBlock(block.rich_text_title, ctx),
    child_blocks,
  };
}

function omitEmptyFromContainerChild(
  block: ContainerBlock["child_blocks"][number],
  ctx: ConversionContext,
): ContainerBlock["child_blocks"][number] {
  switch (block.type) {
    case "rich_text":
      return omitEmptyFromRichTextBlock(block, ctx);
    case "table":
      return omitEmptyFromTableLike(block, ctx);
    case "header":
    case "divider":
    case "section":
    case "image":
    case "context":
      return block;
    default:
      return assertNever(block);
  }
}

function omitEmptyFromRichTextBlock(block: RichTextBlock, ctx: ConversionContext): RichTextBlock {
  return {
    ...block,
    elements: block.elements.map((element) => omitEmptyFromRichTextElement(element, ctx)),
  };
}

function omitEmptyFromRichTextElement(
  element: RichTextElement,
  ctx: ConversionContext,
): RichTextElement {
  switch (element.type) {
    case "rich_text_section":
    case "rich_text_quote":
      return { ...element, elements: omitEmptyInlines(element.elements, ctx, element.type) };
    case "rich_text_preformatted":
      return {
        ...element,
        elements: omitEmptyInlines(element.elements, ctx, element.type).filter(isPreformattedInline),
      };
    case "rich_text_list":
      return {
        ...element,
        elements: element.elements.map((section) => ({
          ...section,
          elements: omitEmptyInlines(section.elements, ctx, "rich_text_list"),
        })),
      };
    default:
      return assertNever(element);
  }
}

function omitEmptyInlines(
  elements: ReadonlyArray<RichTextInline>,
  ctx: ConversionContext,
  nodeType: string,
): RichTextInline[] {
  const kept: RichTextInline[] = [];
  let omitted = 0;
  for (const element of elements) {
    if (isEmptyRichTextInline(element)) {
      omitted += 1;
      continue;
    }
    kept.push(element);
  }
  if (omitted > 0) {
    ctx.degradations.add({
      nodeType,
      from: `${String(omitted)} empty rich_text run${omitted === 1 ? "" : "s"}`,
      to: "omit",
      reason: "Slack rejects empty rich_text text; omitted empty runs",
      path: ctx.path,
    });
  }
  return kept.length > 0 ? kept : [EMPTY_TEXT_PLACEHOLDER];
}

function isEmptyRichTextInline(inline: RichTextInline): boolean {
  switch (inline.type) {
    case "text":
      return inline.text.length === 0;
    case "link":
      return (inline.text ?? "").length === 0 && inline.url.length === 0;
    case "emoji":
    case "user":
    case "channel":
    case "usergroup":
    case "broadcast":
    case "date":
      return false;
    default:
      return assertNever(inline);
  }
}

function isPreformattedInline(inline: RichTextInline): inline is RichTextText | RichTextLink {
  return inline.type === "text" || inline.type === "link";
}
