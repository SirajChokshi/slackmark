import type { Nodes, PhrasingContent, RootContent } from "mdast";

import {
  createPhrasingCursor,
  nextPhrasingCursorItem,
  slackEntityRichTextInlines,
} from "../adapters/inline.js";
import { unknownNodeToPlainText } from "../adapters/block-to-plain-text.js";
import type { Block, MarkdownBlock, RichTextElement, RichTextInline } from "../blocks/types.js";
import type { PlainTextRenderer } from "../types.js";

// Consume escapes before style markers so literal punctuation survives.
const MARKDOWN_PUNCTUATION_RE = /\\([\\`*_{}[\]()#+\-.!>~|])|[*_`~]/g;
const HEADING_PREFIX_RE = /^[ \t]*#{1,6}[ \t]*/;
const QUOTE_PREFIX_RE = /^[ \t]*>[ \t]?/;
const LINE_ENDING_RE = /\r\n?|\n/g;
const WHITESPACE_RE = /\s+/g;
const NON_SPACE_RE = /[^ ]/;

interface ProjectionMatch {
  readonly end: number;
  readonly text: string;
}

/**
 * Deterministic plain-text renderer for notifications / screen readers.
 */
export class DeterministicPlainTextRenderer implements PlainTextRenderer {
  render(markdown: string): string {
    const raw = projectNotificationMarkdown(markdown);
    return raw.length > 0 ? raw : " ";
  }

  renderFromBlocks(blocks: ReadonlyArray<Block>): string {
    return renderDeterministicBlocks(blocks);
  }
}

/**
 * Per-message rendering seam: built-in projection consumes source-node
 * associations, while injected public renderers retain full block control.
 */
export interface BlockNotificationRenderer {
  render(
    blocks: ReadonlyArray<Block>,
    markdownSourceNodes: ReadonlyMap<MarkdownBlock, RootContent>,
    footnoteNumbers: ReadonlyMap<string, number>,
  ): string;
}

export class ProjectedBlockNotificationRenderer implements BlockNotificationRenderer {
  render(
    blocks: ReadonlyArray<Block>,
    markdownSourceNodes: ReadonlyMap<MarkdownBlock, RootContent>,
    footnoteNumbers: ReadonlyMap<string, number>,
  ): string {
    return renderDeterministicBlocks(blocks, markdownSourceNodes, footnoteNumbers);
  }
}

export class DelegatingBlockNotificationRenderer implements BlockNotificationRenderer {
  private readonly renderer: PlainTextRenderer;

  constructor(renderer: PlainTextRenderer) {
    this.renderer = renderer;
  }

  render(
    blocks: ReadonlyArray<Block>,
    _markdownSourceNodes: ReadonlyMap<MarkdownBlock, RootContent>,
    _footnoteNumbers: ReadonlyMap<string, number>,
  ): string {
    return this.renderer.renderFromBlocks(blocks);
  }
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
            ? normalizedNotificationMarkdown(block.text)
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
  return projectSourceNode(node, footnoteNumbers).replace(WHITESPACE_RE, " ").trim();
}

function projectSourceNode(
  node: Nodes,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  switch (node.type) {
    case "root":
    case "blockquote":
      return projectSourceChildren(node.children, "\n", footnoteNumbers);
    case "list": {
      const start = node.start ?? 1;
      return node.children
        .map((item, index) => {
          const marker = node.ordered === true ? `${String(start + index)}. ` : "- ";
          const checkbox = item.checked === true ? "[x] " : item.checked === false ? "[ ] " : "";
          return `${marker}${checkbox}${projectSourceNode(item, footnoteNumbers)}`;
        })
        .join("\n");
    }
    case "listItem":
      return projectSourceChildren(node.children, " ", footnoteNumbers);
    case "table":
      return projectSourceChildren(node.children, "\n", footnoteNumbers);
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
      // `Nodes` is exhaustive at compile time, but parser collaborators can
      // return future mdast extensions at runtime. Keep the never assignment
      // as the known-union check without throwing on untrusted parser output.
      const untrustedNode: unknown = node;
      const knownNode: never = node;
      void knownNode;
      return unknownNodeToPlainText(untrustedNode);
    }
  }
}

function projectSourceChildren(
  children: ReadonlyArray<Nodes>,
  separator: string,
  footnoteNumbers: ReadonlyMap<string, number> | undefined,
): string {
  return children.map((child) => projectSourceNode(child, footnoteNumbers)).join(separator);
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
 * Project the Markdown subset emitted in `markdown` blocks. Code and image alt
 * text are literal regions; normal regions retain the established lightweight
 * projection. Every cursor only moves forward, including malformed input.
 */
function projectNotificationMarkdown(source: string): string {
  const parts: string[] = [];
  const inlineCodeClosers = indexInlineCodeClosers(source);
  let cursor = 0;
  let normalStart = 0;
  let lineHasOnlyIndent = true;

  while (cursor < source.length) {
    const character = source[cursor];
    let match: ProjectionMatch | undefined;

    if (character === "!" && source[cursor + 1] === "[" && !isBackslashEscaped(source, cursor)) {
      const image = imageProjection(source, cursor);
      if (typeof image === "number") {
        lineHasOnlyIndent = lineIndentStateAfter(source, cursor, image, lineHasOnlyIndent);
        cursor = image;
        continue;
      }
      match = image;
    } else if (
      (character === "`" || character === "~") &&
      lineHasOnlyIndent &&
      repeatedCharacterLength(source, cursor, character) >= 3
    ) {
      match = fencedCodeProjection(source, cursor, character);
    }
    if (match === undefined && character === "`" && !isBackslashEscaped(source, cursor)) {
      const closingStart = inlineCodeClosers.get(cursor);
      if (closingStart === undefined) {
        cursor += repeatedCharacterLength(source, cursor, character);
        lineHasOnlyIndent = false;
        continue;
      }
      match = inlineCodeProjection(source, cursor, closingStart);
    }

    if (match !== undefined) {
      appendNormalProjection(parts, source, normalStart, cursor);
      parts.push(match.text);
      lineHasOnlyIndent = lineIndentStateAfter(source, cursor, match.end, lineHasOnlyIndent);
      cursor = match.end;
      normalStart = cursor;
      continue;
    }

    lineHasOnlyIndent = nextLineIndentState(lineHasOnlyIndent, character);
    cursor += 1;
  }

  appendNormalProjection(parts, source, normalStart, source.length);
  return parts.join("").replace(WHITESPACE_RE, " ").trim();
}

function normalizedNotificationMarkdown(source: string): string {
  const raw = projectNotificationMarkdown(source);
  return raw.length > 0 ? raw : " ";
}

function appendNormalProjection(parts: string[], source: string, start: number, end: number): void {
  if (start === end) {
    return;
  }
  const startsAtLineStart = start === 0 || source[start - 1] === "\n" || source[start - 1] === "\r";
  parts.push(projectNormalMarkdown(source.slice(start, end), startsAtLineStart));
}

function projectNormalMarkdown(text: string, startsAtLineStart: boolean): string {
  const entitiesAndLinks = projectMarkdownLinks(slackEntitiesToPlain(text));
  const withoutHeadings = stripLinePrefixes(entitiesAndLinks, startsAtLineStart, HEADING_PREFIX_RE);
  const withoutQuotes = stripLinePrefixes(withoutHeadings, startsAtLineStart, QUOTE_PREFIX_RE);
  return withoutQuotes.replace(MARKDOWN_PUNCTUATION_RE, "$1");
}

function projectMarkdownLinks(source: string): string {
  const parts: string[] = [];
  let cursor = 0;
  let plainStart = 0;

  while (cursor < source.length) {
    if (source[cursor] !== "[" || isBackslashEscaped(source, cursor)) {
      cursor += 1;
      continue;
    }
    const match = markdownLinkProjection(source, cursor);
    if (typeof match === "number") {
      cursor = Math.max(cursor + 1, match);
      continue;
    }
    if (match === undefined) {
      cursor += 1;
      continue;
    }
    parts.push(source.slice(plainStart, cursor), match.text);
    cursor = match.end;
    plainStart = cursor;
  }

  parts.push(source.slice(plainStart));
  return parts.join("");
}

/**
 * Project one inline Markdown link without reparsing the document. Failed
 * candidates return their furthest inspected offset so malformed bracket runs
 * remain linear.
 */
function markdownLinkProjection(
  source: string,
  start: number,
): ProjectionMatch | number | undefined {
  const labelParts: string[] = [];
  let cursor = start + 1;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "]") {
      break;
    }
    if (character === "\r" || character === "\n" || character === "[") {
      return cursor;
    }
    if (character === "\\" && cursor + 1 < source.length) {
      labelParts.push(character, source[cursor + 1] ?? "");
      cursor += 2;
      continue;
    }
    labelParts.push(character);
    cursor += 1;
  }
  if (cursor >= source.length || source[cursor + 1] !== "(") {
    return cursor;
  }

  let depth = 1;
  cursor += 2;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "\\" && cursor + 1 < source.length) {
      cursor += 2;
      continue;
    }
    if (character === "\r" || character === "\n") {
      return cursor;
    }
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth === 0) {
        return { end: cursor + 1, text: labelParts.join("") };
      }
    }
    cursor += 1;
  }
  return cursor;
}

function stripLinePrefixes(text: string, startsAtLineStart: boolean, prefix: RegExp): string {
  const lines = text.split(LINE_ENDING_RE);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    lines[index] = index > 0 || startsAtLineStart ? line.replace(prefix, "") : line;
  }
  return lines.join("\n");
}

/**
 * A number result is the furthest failed parse position. The caller leaves that
 * source normal but resumes there, so overlapping malformed candidates cannot
 * force repeated rescans.
 */
function imageProjection(source: string, start: number): ProjectionMatch | number {
  const altParts: string[] = [];
  let cursor = start + 2;
  let closedAlt = false;

  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "]") {
      closedAlt = true;
      cursor += 1;
      break;
    }
    if (character === "\\" && cursor + 1 < source.length) {
      const escaped = source[cursor + 1] ?? "";
      if (isMarkdownEscapable(escaped)) {
        altParts.push(escaped);
        cursor += 2;
        continue;
      }
    }
    if (character === "\r" || character === "\n") {
      return cursor;
    }
    // Task serialization escapes literal brackets in image alt text. Treat a
    // nested candidate as a new attempt instead of repeatedly scanning its tail.
    if (character === "[") {
      return source[cursor - 1] === "!" ? cursor - 1 : cursor + 1;
    }
    altParts.push(character);
    cursor += 1;
  }

  if (!closedAlt || source[cursor] !== "(") {
    return cursor;
  }

  let depth = 1;
  cursor += 1;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "\\" && cursor + 1 < source.length) {
      cursor += 2;
      continue;
    }
    if (character === "\r" || character === "\n") {
      return cursor;
    }
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth === 0) {
        return { end: cursor + 1, text: altParts.join("") };
      }
    }
    cursor += 1;
  }
  return cursor;
}

function isMarkdownEscapable(character: string): boolean {
  return "\\`*_{}[]()#+-.!>~|".includes(character);
}

function fencedCodeProjection(
  source: string,
  start: number,
  marker: "`" | "~",
): ProjectionMatch | undefined {
  const fenceLength = repeatedCharacterLength(source, start, marker);
  const openingEnd = start + fenceLength;
  const openingLineEnd = lineEnd(source, openingEnd);
  if (marker === "`" && source.slice(openingEnd, openingLineEnd).includes("`")) {
    return undefined;
  }

  const bodyStart = afterLineEnding(source, openingLineEnd);
  let closingLineStart = bodyStart;
  while (closingLineStart < source.length) {
    const closingLineEnd = lineEnd(source, closingLineStart);
    let closingStart = closingLineStart;
    while (source[closingStart] === " " || source[closingStart] === "\t") {
      closingStart += 1;
    }
    const closingLength = repeatedCharacterLength(source, closingStart, marker);
    let trailing = closingStart + closingLength;
    while (source[trailing] === " " || source[trailing] === "\t") {
      trailing += 1;
    }
    if (closingLength >= fenceLength && trailing === closingLineEnd) {
      const bodyEnd = beforeTrailingLineEnding(source, bodyStart, closingLineStart);
      return {
        end: closingStart + closingLength,
        text: source.slice(bodyStart, bodyEnd),
      };
    }
    closingLineStart = afterLineEnding(source, closingLineEnd);
  }

  return { end: source.length, text: source.slice(bodyStart) };
}

function inlineCodeProjection(
  source: string,
  start: number,
  closingStart: number,
): ProjectionMatch {
  const fenceLength = repeatedCharacterLength(source, start, "`");
  const bodyStart = start + fenceLength;
  const normalized = source.slice(bodyStart, closingStart).replace(LINE_ENDING_RE, " ");
  const padded =
    normalized.startsWith(" ") && normalized.endsWith(" ") && NON_SPACE_RE.test(normalized);
  return {
    end: closingStart + fenceLength,
    text: padded ? normalized.slice(1, -1) : normalized,
  };
}

/**
 * Index the next equal-length unescaped backtick run once. Looking ahead from
 * every malformed opener would be quadratic on attacker-controlled Markdown.
 */
function indexInlineCodeClosers(source: string): ReadonlyMap<number, number> {
  const starts: number[] = [];
  const lengths: number[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    if (source[cursor] !== "`" || isBackslashEscaped(source, cursor)) {
      cursor += 1;
      continue;
    }
    const length = repeatedCharacterLength(source, cursor, "`");
    starts.push(cursor);
    lengths.push(length);
    cursor += length;
  }

  const nextByLength = new Map<number, number>();
  const closers = new Map<number, number>();
  for (let index = starts.length - 1; index >= 0; index -= 1) {
    const start = starts[index];
    const length = lengths[index];
    if (start === undefined || length === undefined) {
      continue;
    }
    const next = nextByLength.get(length);
    if (next !== undefined) {
      closers.set(start, next);
    }
    nextByLength.set(length, start);
  }
  return closers;
}

function isBackslashEscaped(source: string, start: number): boolean {
  let backslashes = 0;
  for (let cursor = start - 1; cursor >= 0 && source[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function repeatedCharacterLength(source: string, start: number, character: string): number {
  let cursor = start;
  while (source[cursor] === character) {
    cursor += 1;
  }
  return cursor - start;
}

function lineEnd(source: string, start: number): number {
  let cursor = start;
  while (cursor < source.length && source[cursor] !== "\r" && source[cursor] !== "\n") {
    cursor += 1;
  }
  return cursor;
}

function afterLineEnding(source: string, end: number): number {
  if (source[end] === "\r" && source[end + 1] === "\n") {
    return end + 2;
  }
  return end < source.length ? end + 1 : end;
}

function beforeTrailingLineEnding(source: string, bodyStart: number, end: number): number {
  if (end <= bodyStart) {
    return end;
  }
  if (source[end - 1] === "\n") {
    return source[end - 2] === "\r" ? end - 2 : end - 1;
  }
  return source[end - 1] === "\r" ? end - 1 : end;
}

function lineIndentStateAfter(
  source: string,
  start: number,
  end: number,
  initial: boolean,
): boolean {
  let state = initial;
  for (let cursor = start; cursor < end; cursor += 1) {
    state = nextLineIndentState(state, source[cursor]);
  }
  return state;
}

function nextLineIndentState(current: boolean, character: string | undefined): boolean {
  if (character === "\r" || character === "\n") {
    return true;
  }
  return current && (character === " " || character === "\t");
}

function stripMrkdwn(text: string): string {
  return slackEntitiesToPlain(text).replace(/[*_~`]/g, "");
}

/**
 * Slack entity syntax rendered the way {@link inlinesToPlain} renders the
 * equivalent structured element, so a mention reads the same whether it reached
 * the output as a `rich_text` element or as literal text in a `markdown` block.
 *
 * This has to run before markdown punctuation is stripped. `>` closes every one
 * of these forms and also marks a blockquote, and `#` opens a channel reference
 * and also a heading, so stripping those characters first leaves `<@U123` behind.
 */
function slackEntitiesToPlain(text: string): string {
  const inlines = slackEntityRichTextInlines(text, {});
  return inlines === undefined ? text : inlinesToPlain(inlines);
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
        parts.push(el.fallback ?? formatDateTokensUtc(el.timestamp, el.format));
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

/** One Slack date-format token rendered in UTC, or undefined when unsupported. */
function dateToken(token: string, date: Date): string | undefined {
  const day = date.getUTCDate();
  const month = MONTHS[date.getUTCMonth()] ?? "";
  const shortMonth = month.slice(0, 3);
  const weekday = WEEKDAYS[date.getUTCDay()] ?? "";
  const year = date.getUTCFullYear();

  switch (token) {
    case "date_num":
      return `${String(year)}-${pad2(date.getUTCMonth() + 1)}-${pad2(day)}`;
    // Slack renders {date_slash} month-first: 02/18/2014 (docs example for
    // timestamp 1392734382).
    case "date_slash":
      return `${pad2(date.getUTCMonth() + 1)}/${pad2(day)}/${String(year)}`;
    case "date_long":
    case "date_long_pretty":
      return `${weekday}, ${month} ${ordinal(day)}, ${String(year)}`;
    case "date_long_full":
      return `${month} ${String(day)}, ${String(year)}`;
    // {date} renders "February 18th, 2014" (ordinal + year), not "February 18".
    case "date":
    case "date_pretty":
      return `${month} ${ordinal(day)}, ${String(year)}`;
    case "date_short":
    case "date_short_pretty":
      return `${shortMonth} ${String(day)}, ${String(year)}`;
    case "time":
      return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
    case "time_secs":
      return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
    default:
      return undefined;
  }
}

/**
 * Deterministic UTC rendering of Slack date-format tokens for notification
 * text. A date element without a fallback must not dump raw "{date_short}"
 * tokens into the message preview. Tokens needing a clock ({ago}, relative
 * "pretty" phrasing) render as their absolute equivalents; unknown tokens
 * degrade the whole format to the ISO date.
 * https://docs.slack.dev/messaging/formatting-message-text#date-formatting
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
