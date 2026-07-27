import type { List, ListItem, RootContent } from "mdast";
import { toString } from "mdast-util-to-string";

import type {
  Block,
  MarkdownBlock,
  RichTextBlock,
  RichTextList,
  RichTextSection,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { RICH_TEXT_LIST_INDENT_MAX } from "../constants.js";

import { collectFlattenedUrls, type FlattenedUrl } from "./block-to-plain-text.js";
import { isTaskList } from "./list-adapter.js";
import type { Candidate, NodeAdapter } from "./node-adapter.js";

/**
 * Task lists → markdown block (checkboxes); fallback unicode in rich_text_list.
 */
export class TaskListAdapter implements NodeAdapter {
  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "list" && isTaskList(node);
  }

  plan(node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    const list = node as List;
    const md = serializeTaskList(list);
    return [
      {
        requires: ["markdownBlock"],
        budget: { blocks: 1, markdownChars: md.length },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          flagFlattenedUrls(list, ctx);
          const block: MarkdownBlock = { type: "markdown", text: md };
          return [block];
        },
      },
      {
        budget: { blocks: 1 },
        emit: (ctx: ConversionContext): ReadonlyArray<Block> => {
          flagFlattenedUrls(list, ctx);
          ctx.degradations.add({
            nodeType: "list",
            from: "markdown.task_list",
            to: "rich_text_list.unicode_checkbox",
            reason: "markdownBlock unavailable or budget exhausted",
            path: ctx.path,
          });
          return [unicodeTaskList(list, ctx)];
        },
      },
    ];
  }
}

function serializeTaskList(list: List, indent = 0): string {
  const pad = "  ".repeat(indent);
  const lines: string[] = [];
  for (const item of list.children) {
    const checked = item.checked === true;
    const box = checked ? "[x]" : "[ ]";
    const text = itemText(item);
    lines.push(`${pad}- ${box} ${text}`);
    for (const child of item.children) {
      if (child.type === "list") {
        lines.push(serializeTaskList(child, indent + 1));
      }
    }
  }
  return lines.join("\n");
}

/**
 * Both task-list rungs render item content as plain text ({@link itemText}),
 * so a `[label](url)` or `![alt](url)` inside an item keeps only its label.
 */
function flagFlattenedUrls(list: List, ctx: ConversionContext): void {
  const dropped: FlattenedUrl[] = [];
  collectFlattenedUrls(list, dropped);
  for (const { nodeType, url } of dropped) {
    ctx.degradations.add({
      nodeType,
      from: url,
      to: "label_only",
      reason: "Task list item rendered as plain text; URL dropped",
      path: ctx.path,
    });
  }
}

function itemText(item: ListItem): string {
  const parts: string[] = [];
  for (const child of item.children) {
    if (child.type === "paragraph") {
      parts.push(toString(child));
    } else if (child.type !== "list") {
      parts.push(toString(child));
    }
  }
  return parts.join(" ").trim();
}

function unicodeTaskList(list: List, ctx: ConversionContext): RichTextBlock {
  return {
    type: "rich_text",
    elements: emitUnicodeTaskTree(list, 0, ctx),
  };
}

function emitUnicodeTaskTree(
  list: List,
  indent: number,
  ctx: ConversionContext,
): Array<RichTextList> {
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
    pendingSections.push({
      type: "rich_text_section",
      elements: [{ type: "text", text: `${prefix}${itemText(item)}` }],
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
      out.push(...emitUnicodeTaskTree(child, effectiveIndent + 1, ctx));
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

  return out;
}
