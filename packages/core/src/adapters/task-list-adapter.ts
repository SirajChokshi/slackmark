import type { Blockquote, Code, Definition, List, ListItem, RootContent, Table } from "mdast";

import type {
  Block,
  MarkdownBlock,
  RichTextBlock,
  RichTextInline,
  RichTextList,
  RichTextSection,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { MARKDOWN_CUMULATIVE_MAX_CHARS, RICH_TEXT_LIST_INDENT_MAX } from "../constants.js";

import {
  blockToPlainText,
  collectFlattenedUrls,
  type FlattenedUrl,
  unknownNodeToPlainText,
} from "./block-to-plain-text.js";
import {
  countHoistableImages,
  emitPhrasing,
  hoistedImageBlock,
  type HoistedImage,
} from "./inline.js";
import { isTaskList } from "./list-adapter.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";
import { inertTextToMarkdown, phrasingToMarkdown } from "./phrasing-to-markdown.js";

/**
 * Task lists → markdown block (checkboxes); fallback unicode in rich_text_list.
 *
 * Both rungs carry inline links: Slack renders `[label](url)` in a `markdown`
 * block, and a rich_text section holds real `link` elements next to the unicode
 * checkbox. The markdown rung also preserves nested block syntax; the rich_text
 * fallback discloses block children it has to flatten.
 */
export class TaskListAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "list" && isTaskList(node);
  }

  plan(node: RootContent, ctx: ConversionContext): ReadonlyArray<Candidate> {
    const list = node as List;
    const md = serializeTaskList(list, ctx);
    const hoistCount = countHoistableImagesInTaskList(list, ctx);
    const unicodeReason = ctx.config.capabilities.markdownBlock
      ? `Markdown ${String(MARKDOWN_CUMULATIVE_MAX_CHARS / 1000)}k cumulative character budget exhausted`
      : "markdownBlock capability unavailable";
    const candidates: Candidate[] = [
      {
        requires: ["markdownBlock"],
        budget: { blocks: 1, markdownChars: md.length },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagMarkdownTaskFallbacks(list, emitCtx);
          flagImagesRenderedAsLinks(list, emitCtx);
          const block: MarkdownBlock = { type: "markdown", text: md };
          emitCtx.markdownSourceNodes.set(block, list);
          return [block];
        },
      },
      {
        budget: { blocks: 1 + hoistCount },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagUnicodeCheckboxes(list, emitCtx, unicodeReason);
          return emitUnicodeTaskBlocks(list, emitCtx, HOIST_IMAGES);
        },
      },
    ];
    if (hoistCount > 0) {
      candidates.push({
        budget: { blocks: 1 },
        emit: (emitCtx: ConversionContext): ReadonlyArray<Block> => {
          flagUnicodeCheckboxes(list, emitCtx, unicodeReason);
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

function flagUnicodeCheckboxes(list: List, ctx: ConversionContext, reason: string): void {
  flagRichTextTaskLosses(list, ctx);
  flagBlockChildUrlLoss(list, ctx);
  ctx.degradations.add({
    nodeType: "list",
    from: "markdown.task_list",
    to: "rich_text_list.unicode_checkbox",
    reason,
    path: ctx.path,
  });
}

/**
 * A rich_text_list item can hold inline content and nested lists, but not
 * separate paragraphs, quotes, code blocks, or dividers.
 */
function flagRichTextTaskLosses(list: List, ctx: ConversionContext): void {
  for (const item of list.children) {
    let sawItemBlock = false;
    for (const child of item.children) {
      if (child.type === "list") {
        flagRichTextTaskLosses(child, ctx);
        continue;
      }
      if (child.type === "paragraph") {
        if (sawItemBlock) {
          ctx.degradations.add({
            nodeType: "listItem",
            from: "paragraph",
            to: "inline_text",
            reason: "rich_text_list task item cannot represent separate paragraphs",
            path: ctx.path,
          });
        }
        sawItemBlock = true;
        continue;
      }
      const text = blockToPlainText(child);
      ctx.degradations.add({
        nodeType: "listItem",
        from: child.type,
        to: text.length > 0 ? "text" : "omitted",
        reason:
          text.length > 0
            ? "rich_text_list task item cannot nest block children; flattened to text"
            : "rich_text_list task item cannot nest this block; empty fallback omitted",
        path: ctx.path,
      });
      sawItemBlock = true;
    }
  }
}

/**
 * URLs inside a block child of an item. The rich_text fallback flattens those
 * children to text, which keeps labels only. Inline links in paragraphs and
 * nested lists remain structured.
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
 * Slack's markdown block carries the standard block forms serialized below.
 * Math and raw HTML have no supported rendering there, so their deterministic
 * fallbacks must be disclosed.
 */
function flagMarkdownTaskFallbacks(list: List, ctx: ConversionContext): void {
  for (const item of list.children) {
    for (const child of item.children) {
      flagMarkdownBlockFallback(child, ctx);
    }
  }
}

function flagMarkdownBlockFallback(node: RootContent, ctx: ConversionContext): void {
  if (node.type === "list") {
    flagMarkdownTaskFallbacks(node, ctx);
    return;
  }
  if (node.type === "blockquote") {
    for (const child of node.children) {
      flagMarkdownBlockFallback(child, ctx);
    }
    return;
  }
  if (node.type === "math") {
    ctx.degradations.add({
      nodeType: "math",
      from: "math",
      to: "fenced_code",
      reason: "Slack markdown blocks do not render math; emitted fenced LaTeX",
      path: ctx.path,
    });
    return;
  }
  if (
    node.type !== "paragraph" &&
    node.type !== "heading" &&
    node.type !== "thematicBreak" &&
    node.type !== "code" &&
    node.type !== "table"
  ) {
    ctx.degradations.add({
      nodeType: "listItem",
      from: node.type,
      to: "text",
      reason: "Unsupported task item block flattened into markdown text",
      path: ctx.path,
    });
  }
}

/**
 * Slack renders `![alt](url)` in a `markdown` block as link text, so on that rung
 * the URL survives but the image does not. A fidelity note, not a dropped URL.
 * The rich_text rung hoists images into real image blocks instead.
 */
function flagImagesRenderedAsLinks(list: List, ctx: ConversionContext): void {
  for (const item of list.children) {
    const urls: string[] = [];
    collectRenderedImageUrls(item, ctx.definitions, urls);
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
  const pending: unknown[] = [node];
  const seen = new WeakSet<object>();
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === null || typeof current !== "object" || seen.has(current)) {
      continue;
    }
    seen.add(current);
    const type = readUnknownString(current, "type");
    const url = readUnknownString(current, "url");
    const identifier = readUnknownString(current, "identifier");
    if (type === "image" && url !== undefined) {
      into.push(url);
    }
    if (type === "imageReference" && identifier !== undefined) {
      const resolved = definitions.get(identifier)?.url;
      if (resolved !== undefined) {
        into.push(resolved);
      }
    }
    const children = readUnknownProperty(current, "children");
    if (children.ok && Array.isArray(children.value)) {
      try {
        for (let index = children.value.length - 1; index >= 0; index -= 1) {
          pending.push(Reflect.get(children.value, index));
        }
      } catch {
        // A malformed extension node cannot invalidate the surrounding task.
      }
    }
  }
}

type UnknownProperty = { readonly ok: true; readonly value: unknown } | { readonly ok: false };

function readUnknownProperty(value: object, property: string): UnknownProperty {
  try {
    return { ok: true, value: Reflect.get(value, property) };
  } catch {
    return { ok: false };
  }
}

function readUnknownString(value: object, property: string): string | undefined {
  const read = readUnknownProperty(value, property);
  return read.ok && typeof read.value === "string" ? read.value : undefined;
}

function serializeTaskList(list: List, ctx: ConversionContext): string {
  const lines: string[] = [];
  const ordered = list.ordered === true;
  const start = ordered && list.start !== null && list.start !== undefined ? list.start : 1;
  for (const [index, item] of list.children.entries()) {
    const marker = ordered ? `${String(start + index)}. ` : "- ";
    lines.push(serializeTaskItem(item, marker, ctx));
  }
  return lines.join("\n");
}

/**
 * Keep every mdast child attached to its list item. Continuation indentation is
 * based on the list marker width; the task checkbox belongs to the first
 * paragraph and does not change GFM's container indentation.
 */
function serializeTaskItem(item: ListItem, marker: string, ctx: ConversionContext): string {
  const blocks = item.children.map((child) => taskBlockToMarkdown(child, ctx));
  const first = blocks[0] ?? "";
  const checkbox = taskCheckbox(item.checked);
  const continuationPad = " ".repeat(marker.length);
  const firstIsParagraph = item.children[0]?.type === "paragraph";
  const lines =
    firstIsParagraph || blocks.length === 0
      ? [`${marker}${checkbox}${escapeLeadingCheckbox(item.checked, first)}`]
      : [`${marker}${checkbox}`, indentMarkdownBlock(first, continuationPad)];
  for (const block of blocks.slice(1)) {
    lines.push("", indentMarkdownBlock(block, continuationPad));
  }
  return lines.join("\n");
}

/**
 * `checked` has three states, and a plain bullet is not an unchecked task. A
 * mixed list holds both, so collapsing `undefined` into `false` renders work the
 * author never wrote as unfinished.
 */
function taskCheckbox(checked: boolean | null | undefined): string {
  if (checked === true) {
    return "[x] ";
  }
  if (checked === false) {
    return "[ ] ";
  }
  return "";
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
 * Standard Markdown block forms supported by Slack's markdown block.
 */
function taskBlockToMarkdown(node: RootContent, ctx: ConversionContext): string {
  if (node.type === "paragraph") {
    return phrasingToMarkdown(node.children, ctx.definitions, ctx.footnoteNumbers);
  }
  if (node.type === "heading") {
    return `${"#".repeat(node.depth)} ${phrasingToMarkdown(
      node.children,
      ctx.definitions,
      ctx.footnoteNumbers,
    )}`;
  }
  if (node.type === "thematicBreak") {
    return "---";
  }
  if (node.type === "code") {
    return codeToMarkdown(node);
  }
  if (node.type === "blockquote") {
    return blockquoteToMarkdown(node, ctx);
  }
  if (node.type === "list") {
    return serializeTaskList(node, ctx);
  }
  if (node.type === "table") {
    return tableToMarkdown(node, ctx);
  }
  if (node.type === "math") {
    const value = "value" in node && typeof node.value === "string" ? node.value : "";
    return fencedCodeToMarkdown(value, "latex");
  }
  return inertTextToMarkdown(unknownNodeToPlainText(node));
}

function indentMarkdownBlock(block: string, pad: string): string {
  return block
    .split("\n")
    .map((line) => (line.length > 0 ? `${pad}${line}` : ""))
    .join("\n");
}

function blockquoteToMarkdown(quote: Blockquote, ctx: ConversionContext): string {
  const body = quote.children.map((child) => taskBlockToMarkdown(child, ctx)).join("\n\n");
  return body
    .split("\n")
    .map((line) => (line.length > 0 ? `> ${line}` : ">"))
    .join("\n");
}

function codeToMarkdown(code: Code): string {
  const language =
    code.lang !== null && code.lang !== undefined && code.lang.length > 0 ? code.lang.trim() : "";
  return fencedCodeToMarkdown(code.value, language);
}

function fencedCodeToMarkdown(value: string, language: string): string {
  let longestRun = 0;
  let currentRun = 0;
  for (const character of value) {
    if (character === "`") {
      currentRun += 1;
      longestRun = Math.max(longestRun, currentRun);
    } else {
      currentRun = 0;
    }
  }
  const fence = "`".repeat(Math.max(3, longestRun + 1));
  return `${fence}${language}\n${value}\n${fence}`;
}

function tableToMarkdown(table: Table, ctx: ConversionContext): string {
  const rows = table.children.map((row) =>
    row.children.map((cell) =>
      phrasingToMarkdown(cell.children, ctx.definitions, ctx.footnoteNumbers).replace(/\|/g, "\\|"),
    ),
  );
  const header = rows[0];
  if (header === undefined) {
    return "";
  }
  const separator = header.map((_cell, index) => {
    const alignment = table.align?.[index];
    if (alignment === "left") return ":---";
    if (alignment === "center") return ":---:";
    if (alignment === "right") return "---:";
    return "---";
  });
  return [
    `| ${header.join(" | ")} |`,
    `| ${separator.join(" | ")} |`,
    ...rows.slice(1).map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function emitTaskItemContent(
  item: ListItem,
  ctx: ConversionContext,
): { readonly elements: RichTextInline[]; readonly hoistedImages: HoistedImage[] } {
  const elements: RichTextInline[] = [];
  const hoistedImages: HoistedImage[] = [];
  for (const child of item.children) {
    if (child.type === "list") {
      continue;
    }
    let segment: ReadonlyArray<RichTextInline>;
    if (child.type === "paragraph") {
      const inline = emitPhrasing(child.children, ctx);
      segment = inline.elements;
      hoistedImages.push(...inline.hoistedImages);
    } else {
      const text = blockToPlainText(child, (identifier) => {
        const number = ctx.footnoteNumbers.get(identifier);
        return number === undefined ? `[^${identifier}]` : `[${String(number)}]`;
      });
      segment = text.length > 0 ? [{ type: "text", text, style: undefined }] : [];
    }
    if (segment.length === 0) {
      continue;
    }
    // An item can hold several blocks, and they were separate lines in the source.
    // `emitPhrasing` coalesces adjacent text runs, so without this the last word of
    // one and the first word of the next arrive glued together. `itemMarkdown` joins
    // the same segments with a space; the two rungs have to agree.
    if (elements.length > 0) {
      appendTaskInline(elements, { type: "text", text: " ", style: undefined });
    }
    for (const inline of segment) {
      appendTaskInline(elements, inline);
    }
  }
  return { elements, hoistedImages };
}

function appendTaskInline(elements: RichTextInline[], inline: RichTextInline): void {
  const previous = elements.at(-1);
  if (
    previous?.type === "text" &&
    previous.style === undefined &&
    inline.type === "text" &&
    inline.style === undefined
  ) {
    elements[elements.length - 1] = {
      type: "text",
      text: `${previous.text}${inline.text}`,
      style: undefined,
    };
    return;
  }
  elements.push(inline);
}

function countHoistableImagesInTaskList(list: List, ctx: ConversionContext): number {
  let count = 0;
  for (const item of list.children) {
    for (const child of item.children) {
      if (child.type === "paragraph") {
        count += countHoistableImages(child.children, ctx);
      } else if (child.type === "list") {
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
  const ordered = list.ordered === true;
  const startOffset =
    ordered && list.start !== null && list.start !== undefined && list.start > 1
      ? list.start - 1
      : 0;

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
    const prefix = item.checked === true ? "☑ " : item.checked === false ? "☐ " : "";
    // The checkbox is a character, not a Slack element, so it is simply the
    // first text run — leaving the rest of the item free to hold real links.
    const inline = emitTaskItemContent(item, ctx);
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
    flush(index);
    for (const child of childLists) {
      const nested = emitUnicodeTaskTree(child, effectiveIndent + 1, ctx);
      out.push(...nested.elements);
      hoistedImages.push(...nested.hoistedImages);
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
