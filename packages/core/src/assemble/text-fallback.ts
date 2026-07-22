import type { Block, RichTextElement, RichTextInline } from "../blocks/types.js";
import type { PlainTextRenderer } from "../types.js";

/**
 * Deterministic plain-text renderer for notifications / screen readers.
 */
export class DeterministicPlainTextRenderer implements PlainTextRenderer {
  render(markdown: string): string {
    const parts: string[] = [];
    // Lightweight strip — full fidelity comes from renderFromBlocks after convert.
    let i = 0;
    const src = markdown;
    while (i < src.length) {
      if (src.startsWith("```", i)) {
        const end = src.indexOf("```", i + 3);
        if (end === -1) {
          parts.push(src.slice(i + 3));
          break;
        }
        parts.push(src.slice(i + 3, end).trim());
        i = end + 3;
        continue;
      }
      parts.push(src[i] ?? "");
      i += 1;
    }
    const raw = parts
      .join("")
      .replace(/!\[[^\]]{0,200}\]\([^)]{0,3000}\)/g, " ")
      .replace(/\[([^\]]{0,200})\]\([^)]{0,3000}\)/g, "$1")
      .replace(/[#>*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return raw.length > 0 ? raw : " ";
  }

  renderFromBlocks(blocks: ReadonlyArray<Block>): string {
    const parts: string[] = [];
    for (const block of blocks) {
      switch (block.type) {
        case "header":
          parts.push(block.text.text);
          break;
        case "section":
          if (block.text !== undefined) {
            parts.push(stripMrkdwn(block.text.text));
          }
          break;
        case "rich_text":
          parts.push(richTextToPlain(block.elements));
          break;
        case "markdown":
          parts.push(this.render(block.text));
          break;
        case "divider":
          parts.push("---");
          break;
        case "image":
          parts.push(block.alt_text);
          break;
        case "context":
          for (const el of block.elements) {
            if (el.type === "mrkdwn" || el.type === "plain_text") {
              parts.push(stripMrkdwn(el.text));
            }
          }
          break;
        case "table":
        case "data_table":
          parts.push(tableToPlain(block.rows));
          break;
        case "data_visualization":
          parts.push(block.title);
          break;
        case "container":
          if (block.title !== undefined) {
            parts.push(block.title.text);
          }
          parts.push(this.renderFromBlocks(block.child_blocks));
          break;
        default:
          break;
      }
    }
    const text = parts
      .map((p) => p.trim())
      .filter((p) => p.length > 0)
      .join("\n")
      .trim();
    return text.length > 0 ? text : " ";
  }
}

function stripMrkdwn(text: string): string {
  return text
    .replace(/<([^|>]{1,3000})\|([^>]{0,500})>/g, "$2")
    .replace(/<([^>]{1,3000})>/g, "$1")
    .replace(/[*_~`]/g, "");
}

function richTextToPlain(elements: ReadonlyArray<RichTextElement>): string {
  const parts: string[] = [];
  for (const el of elements) {
    switch (el.type) {
      case "rich_text_section":
      case "rich_text_quote":
        parts.push(inlinesToPlain(el.elements));
        break;
      case "rich_text_list":
        for (const item of el.elements) {
          parts.push(`• ${inlinesToPlain(item.elements)}`);
        }
        break;
      case "rich_text_preformatted":
        parts.push(inlinesToPlain(el.elements));
        break;
      default:
        break;
    }
  }
  return parts.join("\n");
}

function inlinesToPlain(elements: ReadonlyArray<RichTextInline>): string {
  const parts: string[] = [];
  for (const el of elements) {
    switch (el.type) {
      case "text":
        parts.push(el.text);
        break;
      case "link":
        parts.push(el.text ?? el.url);
        break;
      case "emoji":
        parts.push(`:${el.name}:`);
        break;
      case "user":
        parts.push(`@${el.user_id}`);
        break;
      case "channel":
        parts.push(`#${el.channel_id}`);
        break;
      case "usergroup":
        parts.push(`@${el.usergroup_id}`);
        break;
      case "broadcast":
        parts.push(`@${el.range}`);
        break;
      case "date":
        parts.push(el.fallback ?? el.format);
        break;
      default:
        break;
    }
  }
  return parts.join("");
}

function tableToPlain(rows: ReadonlyArray<ReadonlyArray<unknown>>): string {
  const lines: string[] = [];
  for (const row of rows) {
    const cells = row.map((cell) => cellPlain(cell));
    lines.push(cells.join(" | "));
  }
  return lines.join("\n");
}

function cellPlain(cell: unknown): string {
  if (typeof cell !== "object" || cell === null) {
    return "";
  }
  const c = cell as { type?: string; text?: string; value?: number; elements?: unknown };
  if (c.type === "raw_text" && typeof c.text === "string") {
    return c.text;
  }
  if (c.type === "raw_number") {
    return typeof c.text === "string" ? c.text : String(c.value ?? "");
  }
  if (c.type === "rich_text" && Array.isArray(c.elements)) {
    return richTextToPlain(c.elements as RichTextElement[]);
  }
  return "";
}
