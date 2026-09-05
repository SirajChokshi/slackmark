import type { Nodes, PhrasingContent, RootContent } from "mdast";

import { unknownNodeToPlainText } from "../adapters/block-to-plain-text.js";
import { scanSlackEntityRichText } from "../adapters/inline.js";
import { createPhrasingCursor, nextPhrasingCursorItem } from "../adapters/slack-labeled-link.js";
import type {
  Block,
  MarkdownBlock,
  RichTextElement,
  RichTextInline,
  RichTextList,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import type { PlainTextRenderer } from "../types.js";

const MARKDOWN_PUNCTUATION_RE = /\\([\\`*_{}[\]()#+\-.!>~|])|[*_`~]/g;
const HEADING_PREFIX_RE = /^[ \t]*#{1,6}[ \t]*/;
const QUOTE_PREFIX_RE = /^[ \t]*>[ \t]?/;
const LINE_ENDING_RE = /\r\n?|\n/g;
const WHITESPACE_RE = /\s+/g;

/**
 * Deterministic plain-text renderer for notifications and screen readers.
 */
export class DeterministicPlainTextRenderer implements PlainTextRenderer {
  render(markdown: string): string {
    const raw = projectEmergencyMarkdown(markdown);
    return raw.length > 0 ? raw : " ";
  }

  renderFromBlocks(blocks: ReadonlyArray<Block>): string {
    return renderDeterministicBlocks(blocks);
  }
}

export function renderNotificationText(
  blocks: ReadonlyArray<Block>,
  ctx: ConversionContext,
  renderer: PlainTextRenderer | undefined,
): string {
  return renderer === undefined
    ? renderDeterministicBlocks(blocks, ctx.markdownSourceNodes, ctx.footnoteNumbers)
    : renderer.renderFromBlocks(blocks);
}

function renderDeterministicBlocks(
  blocks: ReadonlyArray<Block>,
  markdownSourceNodes?: ReadonlyMap<MarkdownBlock, RootContent>,
  footnoteNumbers?: ReadonlyMap<string, number>,
): string {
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
      case "markdown": {
        const sourceNode = markdownSourceNodes?.get(block);
        parts.push(
          sourceNode === undefined
            ? projectEmergencyMarkdown(block.text)
            : sourceNodeToNotificationText(sourceNode, footnoteNumbers),
        );
        break;
      }
      case "divider":
        parts.push("---");
        break;
      case "image":
        parts.push(block.alt_text);
        break;
      case "context":
        for (const element of block.elements) {
          if (element.type === "mrkdwn" || element.type === "plain_text") {
            parts.push(stripMrkdwn(element.text));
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
        parts.push(
          renderDeterministicBlocks(block.child_blocks, markdownSourceNodes, footnoteNumbers),
        );
        break;
      default:
        break;
    }
  }
  const text = parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join("\n")
    .trim();
  return text.length > 0 ? text : " ";
}

function sourceNodeToNotificationText(
  node: RootContent,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  return projectSourceNode(node, footnoteNumbers).trim();
}

function projectSourceNode(
  node: Nodes,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  try {
    return projectKnownSourceNode(node, footnoteNumbers);
  } catch {
    return projectUnknownSourceNode(node);
  }
}

function projectKnownSourceNode(
  node: Nodes,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  switch (node.type) {
    case "root":
    case "blockquote":
      return projectSourceChildren(node.children, " ", footnoteNumbers);
    case "list": {
      const start = node.start ?? 1;
      return node.children
        .map((item, index) => {
          const marker = node.ordered === true ? `${String(start + index)}. ` : "- ";
          const checkbox = item.checked === true ? "[x] " : item.checked === false ? "[ ] " : "";
          return `${marker}${checkbox}${projectSourceNode(item, footnoteNumbers).trim()}`;
        })
        .join(" ");
    }
    case "listItem":
      return projectSourceChildren(node.children, " ", footnoteNumbers);
    case "table":
      return projectSourceChildren(node.children, " ", footnoteNumbers);
    case "tableRow":
      return projectSourceChildren(node.children, " | ", footnoteNumbers);
    case "paragraph":
    case "heading":
    case "tableCell":
    case "delete":
    case "emphasis":
    case "strong":
    case "link":
    case "linkReference":
      return projectPhrasingChildren(node.children, footnoteNumbers);
    case "image":
    case "imageReference":
      return slackEntitiesToPlain(node.alt ?? "");
    case "inlineCode":
    case "code":
    case "inlineMath":
    case "math":
      return node.value;
    case "text":
    case "html":
      return slackEntitiesToPlain(node.value);
    case "break":
      return " ";
    case "footnoteReference": {
      const number = footnoteNumbers?.get(node.identifier);
      return number === undefined ? `[^${node.label ?? node.identifier}]` : `[${String(number)}]`;
    }
    case "thematicBreak":
      return "---";
    case "definition":
    case "footnoteDefinition":
      return "";
    case "yaml":
      return node.value;
    default: {
      const untrustedNode: unknown = node;
      const knownNode: never = node;
      void knownNode;
      return projectUnknownSourceNode(untrustedNode);
    }
  }
}

function projectUnknownSourceNode(node: unknown): string {
  return unknownNodeToPlainText(node).replace(WHITESPACE_RE, " ");
}

function projectSourceChildren(
  children: ReadonlyArray<Nodes>,
  separator: string,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  return children.map((child) => projectSourceNode(child, footnoteNumbers).trim()).join(separator);
}

function projectPhrasingChildren(
  children: ReadonlyArray<PhrasingContent>,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  const parts: string[] = [];
  const cursor = createPhrasingCursor(children);
  for (
    let item = nextPhrasingCursorItem(cursor);
    item !== undefined;
    item = nextPhrasingCursorItem(cursor)
  ) {
    if (item.kind === "slackLabeledLink") {
      parts.push(slackEntitiesToPlain(item.parts.leadingText));
      parts.push(item.parts.label);
      continue;
    }
    parts.push(projectSourceNode(item.node, footnoteNumbers));
  }
  return parts.join("");
}

/**
 * Bounded best-effort source projector for emergency conversion and explicit
 * pass-through Markdown strategy. It intentionally does not parse links,
 * titles, images, or code fences; the associated-AST path above owns semantic
 * projection, while this path stays linear and cannot become a second parser.
 */
function projectEmergencyMarkdown(source: string): string {
  const lines = source.replace(LINE_ENDING_RE, "\n").split("\n");
  const projected = lines.map((line) => {
    const withoutHeading = line.replace(HEADING_PREFIX_RE, "");
    const withoutQuote = withoutHeading.replace(QUOTE_PREFIX_RE, "");
    const entities = slackEntitiesToPlain(withoutQuote);
    return entities.replace(MARKDOWN_PUNCTUATION_RE, "$1");
  });
  return projected.join(" ").replace(WHITESPACE_RE, " ").trim();
}

function stripMrkdwn(text: string): string {
  return slackEntitiesToPlain(text).replace(/[*_~`]/g, "");
}

function slackEntitiesToPlain(text: string): string {
  const scan = scanSlackEntityRichText(text, {});
  return scan === undefined ? text : inlinesToPlain(scan.elements);
}

function richTextToPlain(elements: ReadonlyArray<RichTextElement>): string {
  const parts: string[] = [];
  for (const element of elements) {
    switch (element.type) {
      case "rich_text_section":
      case "rich_text_quote":
        parts.push(inlinesToPlain(element.elements));
        break;
      case "rich_text_list": {
        parts.push(richTextListToPlain(element));
        break;
      }
      case "rich_text_preformatted":
        parts.push(inlinesToPlain(element.elements));
        break;
      default:
        break;
    }
  }
  return parts.join("\n");
}

function richTextListToPlain(list: RichTextList): string {
  const indentation = "  ".repeat(list.indent ?? 0);
  const offset = list.offset ?? 0;
  return list.elements
    .map((item, index) => {
      const marker = list.style === "ordered" ? `${String(offset + index + 1)}.` : "•";
      const continuationIndentation = `${indentation}${" ".repeat(marker.length + 1)}`;
      const content = inlinesToPlain(item.elements).replaceAll(
        "\n",
        `\n${continuationIndentation}`,
      );
      return `${indentation}${marker} ${content}`;
    })
    .join("\n");
}

function inlinesToPlain(elements: ReadonlyArray<RichTextInline>): string {
  const parts: string[] = [];
  for (const element of elements) {
    switch (element.type) {
      case "text":
        parts.push(element.text);
        break;
      case "link":
        parts.push(element.text ?? element.url);
        break;
      case "emoji":
        parts.push(`:${element.name}:`);
        break;
      // Slack only pings on bracketed tokens in the top-level `text` field.
      // docs.slack.dev/messaging/formatting-message-text
      case "user":
        parts.push(`<@${element.user_id}>`);
        break;
      case "channel":
        parts.push(`<#${element.channel_id}>`);
        break;
      case "usergroup":
        parts.push(`<!subteam^${element.usergroup_id}>`);
        break;
      case "broadcast":
        parts.push(`<!${element.range}>`);
        break;
      case "date":
        parts.push(element.fallback ?? formatDateTokensUtc(element.timestamp, element.format));
        break;
      default:
        break;
    }
  }
  return parts.join("");
}

const DATE_TOKEN_RE = /\{([a-z_]+)\}/g;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function ordinal(value: number): string {
  const remainder = value % 100;
  if (remainder >= 11 && remainder <= 13) {
    return `${String(value)}th`;
  }
  switch (value % 10) {
    case 1:
      return `${String(value)}st`;
    case 2:
      return `${String(value)}nd`;
    case 3:
      return `${String(value)}rd`;
    default:
      return `${String(value)}th`;
  }
}

function dateToken(token: string, date: Date): string | undefined {
  const day = date.getUTCDate();
  const month = MONTHS[date.getUTCMonth()] ?? "";
  const shortMonth = month.slice(0, 3);
  const weekday = WEEKDAYS[date.getUTCDay()] ?? "";
  const year = date.getUTCFullYear();

  switch (token) {
    case "date_num":
      return `${String(year)}-${pad2(date.getUTCMonth() + 1)}-${pad2(day)}`;
    case "date_slash":
      return `${pad2(date.getUTCMonth() + 1)}/${pad2(day)}/${String(year)}`;
    case "date_long":
    case "date_long_pretty":
      return `${weekday}, ${month} ${ordinal(day)}, ${String(year)}`;
    case "date_long_full":
      return `${month} ${String(day)}, ${String(year)}`;
    case "date":
    case "date_pretty":
      return `${month} ${ordinal(day)}, ${String(year)}`;
    case "date_short":
    case "date_short_pretty":
      return `${shortMonth} ${String(day)}, ${String(year)}`;
    case "time":
      return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
    case "time_secs":
      return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(
        date.getUTCSeconds(),
      )}`;
    default:
      return undefined;
  }
}

/**
 * Deterministic UTC rendering of Slack date-format tokens for notification
 * text. Relative and unknown tokens degrade to an absolute ISO date.
 */
function formatDateTokensUtc(timestamp: number, format: string): string {
  const date = new Date(timestamp * 1000);
  if (!Number.isFinite(timestamp) || Number.isNaN(date.getTime())) {
    return String(timestamp);
  }
  let unsupported = false;
  const formatted = format.replace(DATE_TOKEN_RE, (_match, token: string) => {
    const replacement = dateToken(token, date);
    if (replacement === undefined) {
      unsupported = true;
      return "";
    }
    return replacement;
  });
  if (format.length === 0 || unsupported) {
    return date.toISOString().slice(0, 10);
  }
  return formatted;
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
  const value = cell as {
    readonly type?: string;
    readonly text?: string;
    readonly value?: number;
    readonly elements?: unknown;
  };
  if (value.type === "raw_text" && typeof value.text === "string") {
    return value.text;
  }
  if (value.type === "raw_number") {
    return typeof value.text === "string" ? value.text : String(value.value ?? "");
  }
  if (value.type === "rich_text" && Array.isArray(value.elements)) {
    return richTextToPlain(value.elements as RichTextElement[]);
  }
  return "";
}
