import type { Definition, List, ListItem, PhrasingContent, RootContent } from "mdast";

import type {
  Block,
  MarkdownBlock,
  RichTextBlock,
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
import { isTaskList } from "./list-adapter.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { phrasingToMarkdown } from "./phrasing-to-markdown.js";

/**
 * Task lists → markdown block (checkboxes); fallback unicode in rich_text_list.
 *
 * Both rungs carry inline links: Slack renders `[label](url)` in a `markdown`
 * block, and a rich_text section holds real `link` elements next to the unicode
 * checkbox. Only a block child of an item (a table, a code fence) still has to
 * be flattened, and only that flattening drops URLs.
 */
export class TaskListAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "list" && isTaskList(node);
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const list = node as List;
    const md = serializeTaskList(list, ctx.definitions);
    const hoistCount = countHoistableImagesInTaskList(list, ctx);
    const candidates: Candidate[] = [
      {
        requires: ["markdownBlock"],
        budget: { blocks: 1, markdownChars: md.length },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagBlockChildUrlLoss(list, emitCtx);
          flagImagesRenderedAsLinks(list, emitCtx);
          const block: MarkdownBlock = { type: "markdown", text: md };
          return [block];
        },
      },
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagUnicodeCheckboxes(list, emitCtx);
          return emitUnicodeTaskBlocks(list, emitCtx, HOIST_IMAGES);
        },
      },
    ];
    if (hoistCount > 0) {
      candidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagUnicodeCheckboxes(list, emitCtx);
          emitCtx.degradations.add({
            nodeType: "list",
            from: "rich_text+images",
            to: "rich_text",
            reason: "Budget exhausted for hoisted task list images; emitting text only",
            path: emitCtx.path,
          });
          return emitUnicodeTaskBlocks(list, emitCtx, TEXT_ONLY);
        },
      });
    }
    return candidates;
  }
}

function flagUnicodeCheckboxes(list: List, ctx: ConversionContext): void {
  flagBlockChildUrlLoss(list, ctx);
  ctx.degradations.add({
    nodeType: "list",
    from: "markdown.task_list",
    to: "rich_text_list.unicode_checkbox",
    reason: "markdownBlock unavailable or budget exhausted",
    path: ctx.path,
  });
}

/**
 * URLs inside a block child of an item. Both rungs flatten a table or code fence
 * to plain text, which keeps labels only, so this loss is real on either path.
 * Inline links in a paragraph are not flagged: both rungs now carry them.
 */
function flagBlockChildUrlLoss(list: List, ctx: ConversionContext): void {
  for (const item of list.children) {
    for (const child of item.children) {
      if (child.type === "list") {
        flagBlockChildUrlLoss(child, ctx);
        continue;
      }
      if (child.type === "paragraph") {
        continue;
      }
      const urls: FlattenedUrl[] = [];
      collectFlattenedUrls(child, urls);
      for (const { nodeType, url } of urls) {
        ctx.degradations.add({
          nodeType,
          from: url,
          to: "label_only",
          reason: "Block child of task list item flattened into text; URL dropped",
          path: ctx.path,
        });
      }
    }
  }
}

/**
 * Slack renders `![alt](url)` in a `markdown` block as link text, so on that rung
 * the URL survives but the image does not. A fidelity note, not a dropped URL.
 * The rich_text rung hoists images into real image blocks instead.
 */
function flagImagesRenderedAsLinks(list: List, ctx: ConversionContext): void {
  for (const item of list.children) {
    for (const child of item.children) {
      if (child.type === "list") {
        flagImagesRenderedAsLinks(child, ctx);
        continue;
      }
      if (child.type !== "paragraph") {
        continue;
      }
      const urls: string[] = [];
      collectRenderedImageUrls(child, ctx.definitions, urls);
      for (const url of urls) {
        ctx.degradations.add({
          nodeType: "image",
          from: url,
          to: "link",
          reason: "Slack renders images in a markdown block as link text",
          path: ctx.path,
        });
      }
    }
  }
}

/**
 * Image URLs this rung will render as link text, reference images included.
 * {@link collectFlattenedUrls} cannot see those: a reference carries an identifier,
 * not a url. But {@link phrasingToMarkdown} resolves it and emits the same
 * `![alt](url)`, so it loses the same fidelity and owes the same note. An
 * unresolvable reference emits no image, and so is correctly skipped here.
 */
function collectRenderedImageUrls(
  node: unknown,
  definitions: ReadonlyMap<string, Definition>,
  into: string[],
): void {
  if (node === null || typeof node !== "object") {
    return;
  }
  const record = node as {
    readonly type?: string;
    readonly url?: string;
    readonly identifier?: string;
    readonly children?: ReadonlyArray<unknown>;
  };
  if (record.type === "image" && typeof record.url === "string") {
    into.push(record.url);
  }
  if (record.type === "imageReference" && typeof record.identifier === "string") {
    const resolved = definitions.get(record.identifier)?.url;
    if (resolved !== undefined) {
      into.push(resolved);
    }
  }
  for (const child of record.children ?? []) {
    collectRenderedImageUrls(child, definitions, into);
  }
}

function serializeTaskList(
  list: List,
  definitions: ReadonlyMap<string, Definition>,
  indent = 0,
): string {
  const pad = "  ".repeat(indent);
  const lines: string[] = [];
  for (const item of list.children) {
    const text = itemMarkdown(item, definitions);
    lines.push(`${pad}${taskMarker(item.checked)}${escapeLeadingCheckbox(item.checked, text)}`);
    for (const child of item.children) {
      if (child.type === "list") {
        lines.push(serializeTaskList(child, definitions, indent + 1));
      }
    }
  }
  return lines.join("\n");
}

/**
 * `checked` has three states, and a plain bullet is not an unchecked task. A
 * mixed list holds both, so collapsing `undefined` into `false` renders work the
 * author never wrote as unfinished. The rich_text rung already omits the prefix
 * for these items; this keeps the two rungs saying the same thing.
 */
function taskMarker(checked: boolean | null | undefined): string {
  if (checked === true) {
    return "- [x] ";
  }
  if (checked === false) {
    return "- [ ] ";
  }
  return "- ";
}

/**
 * A plain item whose text happens to start with `[x]` would be re-parsed as a
 * checked task once the marker in front of it is a bare bullet, which is the same
 * meaning change {@link taskMarker} exists to avoid. `- [x] ` with a trailing
 * space is exactly this: GFM reads it as a plain item whose literal text is
 * `[x]`. Escaping the bracket keeps it literal.
 */
function escapeLeadingCheckbox(checked: boolean | null | undefined, text: string): string {
  if (checked !== undefined && checked !== null) {
    return text;
  }
  return /^\[[ xX]\]/.test(text) ? `\\${text}` : text;
}

/**
 * Item content as inline markdown. Slack renders links, emphasis and code in a
 * `markdown` block, so flattening those to bare text would discard fidelity the
 * destination carries natively.
 */
function itemMarkdown(item: ListItem, definitions: ReadonlyMap<string, Definition>): string {
  const parts: string[] = [];
  for (const child of item.children) {
    if (child.type === "paragraph") {
      parts.push(phrasingToMarkdown(child.children, definitions));
    } else if (child.type !== "list") {
      // A table or code fence has no inline markdown form that survives inside a
      // single list item; `flagMarkdownRungLosses` accounts for what this drops.
      parts.push(blockToPlainText(child));
    }
  }
  return parts.join(" ").trim();
}

/** Phrasing content of a task item, for hoist counting and for emission. */
function taskItemPhrasing(item: ListItem): PhrasingContent[] {
  const phrasing: PhrasingContent[] = [];
  for (const child of item.children) {
    let segment: ReadonlyArray<PhrasingContent> = [];
    if (child.type === "paragraph") {
      segment = child.children;
    } else if (child.type !== "list") {
      const text = blockToPlainText(child);
      segment = text.length > 0 ? [{ type: "text", value: text }] : [];
    }
    if (segment.length === 0) {
      continue;
    }
    // An item can hold several blocks, and they were separate lines in the source.
    // `emitPhrasing` coalesces adjacent text runs, so without this the last word of
    // one and the first word of the next arrive glued together. `itemMarkdown` joins
    // the same segments with a space; the two rungs have to agree.
    if (phrasing.length > 0) {
      phrasing.push({ type: "text", value: " " });
    }
    phrasing.push(...segment);
  }
  return phrasing;
}

function countHoistableImagesInTaskList(list: List, ctx: ConversionContext): number {
  let count = 0;
  for (const item of list.children) {
    count += countHoistableImages(taskItemPhrasing(item), ctx);
    for (const child of item.children) {
      if (child.type === "list") {
        count += countHoistableImagesInTaskList(child, ctx);
      }
    }
  }
  return count;
}

/** Named at the call site, because `emitUnicodeTaskBlocks(list, ctx, true)` says nothing. */
const HOIST_IMAGES = true;
const TEXT_ONLY = false;

function emitUnicodeTaskBlocks(
  list: List,
  ctx: ConversionContext,
  hoistImages: boolean,
): ReadonlyArray<Block> {
  const { elements, hoistedImages } = emitUnicodeTaskTree(list, 0, ctx);
  const block: RichTextBlock = { type: "rich_text", elements };
  const blocks: Block[] = [block];
  if (!hoistImages) {
    return blocks;
  }
  for (const image of hoistedImages) {
    blocks.push(hoistedImageBlock(image, ctx));
  }
  return blocks;
}

function emitUnicodeTaskTree(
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
      reason: "Task list indent clamped at 6",
      path: ctx.path,
    });
    effectiveIndent = RICH_TEXT_LIST_INDENT_MAX;
  }

  // Same interleaving as the list adapter: nest under the last item of each
  // same-indent chunk (Slack's flat indent model).
  const out: RichTextList[] = [];
  const hoistedImages: HoistedImage[] = [];
  let pendingSections: RichTextSection[] = [];

  const flush = (): void => {
    if (pendingSections.length === 0) {
      return;
    }
    out.push({
      type: "rich_text_list",
      style: "bullet",
      elements: pendingSections,
      indent: effectiveIndent,
    });
    pendingSections = [];
  };

  for (const item of list.children) {
    const prefix = item.checked === true ? "☑ " : item.checked === false ? "☐ " : "";
    // The checkbox is a character, not a Slack element, so it is simply the
    // first text run — leaving the rest of the item free to hold real links.
    const inline = emitPhrasing(taskItemPhrasing(item), ctx);
    hoistedImages.push(...inline.hoistedImages);
    // An empty text run is not valid Slack, so the prefix is only its own
    // element when there is one, and an empty item still needs something.
    const elements =
      prefix === ""
        ? [...inline.elements]
        : [{ type: "text" as const, text: prefix }, ...inline.elements];
    pendingSections.push({
      type: "rich_text_section",
      elements: elements.length > 0 ? elements : [{ type: "text", text: " " }],
    });
    const childLists: List[] = [];
    for (const child of item.children) {
      if (child.type === "list") {
        childLists.push(child);
      }
    }
    if (childLists.length === 0) {
      continue;
    }
    flush();
    for (const child of childLists) {
      const nested = emitUnicodeTaskTree(child, effectiveIndent + 1, ctx);
      out.push(...nested.elements);
      hoistedImages.push(...nested.hoistedImages);
    }
  }
  flush();

  if (out.length === 0) {
    out.push({
      type: "rich_text_list",
      style: "bullet",
      elements: [{ type: "rich_text_section", elements: [{ type: "text", text: " " }] }],
      indent: effectiveIndent,
    });
  }

  return { elements: out, hoistedImages };
}
