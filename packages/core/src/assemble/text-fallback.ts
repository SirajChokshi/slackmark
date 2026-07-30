import type { List, ListItem, Nodes } from "mdast";

import { assertNever } from "../assert-never.js";
import { isValidLinkUrl, slackEntityRichTextInlines } from "../adapters/inline.js";
import type { Block, RichTextElement, RichTextInline } from "../blocks/types.js";
import { parseCommonMarkAst } from "../parsers/remark-markdown-parser.js";
import type { PlainTextRenderer } from "../types.js";

const SLACK_ENTITY_RE = /(?<!<)<([^<>]{1,3000})>(?!>)/g;
// Match escapes before style markers so escaped punctuation remains literal.
const MARKDOWN_PUNCTUATION_RE = /\\([\\`*_{}[\]()#+\-.!>~|])|[*_`~]/g;
const HEADING_PREFIX_RE = /^[ \t]*#{1,6}[ \t]*/;
const QUOTE_PREFIX_RE = /^[ \t]*>[ \t]?/;
const LINE_ENDING_RE = /\r\n?|\n/g;
const WHITESPACE_RE = /\s+/g;
const NON_SPACE_RE = /[^ ]/;
const LINK_PARSE_MAX_NESTING = 256;

interface ProjectionMatch {
  readonly end: number;
  readonly text: string;
}

interface CodeRunIndex {
  readonly closers: ReadonlyMap<number, number>;
  readonly escapedStarts: ReadonlySet<number>;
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

function projectNotificationMarkdown(source: string): string {
  const codeRuns = indexInlineCodeRuns(source);
  const parserWorkExceeded = exceedsLinkParseNesting(source, codeRuns);
  let raw: string;
  if (parserWorkExceeded) {
    raw = projectCodeAwareLiteral(source, codeRuns);
  } else {
    try {
      raw = projectAstNode(parseCommonMarkAst(source), source);
    } catch {
      // Notification rendering is the final total-function fallback. A parser
      // defect must retain user content instead of failing the conversion.
      raw = projectCodeAwareLiteral(source, codeRuns);
    }
  }
  return raw.replace(WHITESPACE_RE, " ").trim();
}

function projectNormalMarkdown(text: string, startsAtLineStart: boolean): string {
  const entities = projectInlineMarkdownText(text);
  const withoutHeadings = stripLinePrefixes(entities, startsAtLineStart, HEADING_PREFIX_RE);
  const withoutQuotes = stripLinePrefixes(withoutHeadings, startsAtLineStart, QUOTE_PREFIX_RE);
  return withoutQuotes;
}

function projectInlineMarkdownText(text: string): string {
  return slackEntitiesToPlain(text).replace(MARKDOWN_PUNCTUATION_RE, "$1");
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
 * Project remark's canonical CommonMark interpretation instead of duplicating
 * link, image, title, and destination grammars here.
 */
function projectAstNode(node: Nodes, source: string): string {
  switch (node.type) {
    case "root":
    case "blockquote":
      return projectAstChildren(node.children, source, "\n");
    case "list":
      return projectAstList(node, source);
    case "listItem":
      return projectAstChildren(node.children, source, " ");
    case "table":
      return projectAstChildren(node.children, source, "\n");
    case "tableRow":
      return projectAstChildren(node.children, source, " | ");
    case "paragraph":
    case "heading":
    case "tableCell":
    case "delete":
    case "emphasis":
    case "strong":
    case "link":
    case "linkReference":
      return projectAstChildren(node.children, source, "");
    case "image":
    case "imageReference":
      return slackEntitiesToPlain(node.alt ?? "");
    case "inlineCode":
    case "code":
    case "inlineMath":
    case "math":
      return node.value;
    case "text":
      return projectInlineMarkdownText(sourceFragment(node, source) ?? node.value);
    case "html":
      return slackEntitiesToPlain(node.value);
    case "break":
      return " ";
    case "footnoteReference":
      return projectInlineMarkdownText(
        sourceFragment(node, source) ?? `[^${node.label ?? node.identifier}]`,
      );
    case "thematicBreak":
      return projectInlineMarkdownText(sourceFragment(node, source) ?? "---");
    case "definition":
    case "footnoteDefinition":
      return "";
    case "yaml":
      return node.value;
    default:
      return assertNever(node);
  }
}

function projectAstChildren(
  children: ReadonlyArray<Nodes>,
  source: string,
  separator: string,
): string {
  return children
    .map((child) => {
      if (
        (child.type === "link" || child.type === "linkReference") &&
        isEscapedImageLink(child, source)
      ) {
        return projectInlineMarkdownText(sourceFragment(child, source) ?? "");
      }
      return projectAstNode(child, source);
    })
    .join(separator);
}

function isEscapedImageLink(node: Nodes, source: string): boolean {
  const start = node.position?.start.offset;
  return start !== undefined && source[start - 1] === "!" && isBackslashEscaped(source, start - 1);
}

function projectAstList(list: List, source: string): string {
  const orderedStart = list.start ?? 1;
  return list.children
    .map((item, index) => {
      const marker = sourceListMarker(item, list, orderedStart + index, source);
      const markerPrefix = marker.length > 0 ? `${marker} ` : "";
      const checkbox = item.checked === true ? "[x] " : item.checked === false ? "[ ] " : "";
      return `${markerPrefix}${checkbox}${projectAstNode(item, source)}`;
    })
    .join("\n");
}

function sourceListMarker(item: ListItem, list: List, ordinal: number, source: string): string {
  const offset = item.position?.start.offset;
  if (offset !== undefined) {
    if (list.ordered !== true) {
      const marker = source[offset] ?? "";
      // Preserve the historical lightweight projection, which treated `*`
      // bullets as Markdown punctuation but retained `-` and `+`.
      return marker === "*" ? "" : marker;
    }
    let end = offset;
    while (source[end] !== undefined && source[end] !== " " && source[end] !== "\t") {
      end += 1;
    }
    if (end > offset) {
      return source.slice(offset, end);
    }
  }
  return list.ordered === true ? `${String(ordinal)}.` : "-";
}

function sourceFragment(node: Nodes, source: string): string | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? undefined : source.slice(start, end);
}

/**
 * Micromark's label resolution is superlinear at attacker-controlled nesting
 * depths. Cap active label nesting before invoking remark; code spans and
 * fences are skipped because brackets inside them never enter label parsing.
 */
function exceedsLinkParseNesting(source: string, codeRuns: CodeRunIndex): boolean {
  let cursor = 0;
  let nesting = 0;
  let lineHasOnlyIndent = true;
  while (cursor < source.length) {
    const character = source[cursor];
    const fence =
      lineHasOnlyIndent && (character === "`" || character === "~")
        ? fencedCodeProjection(source, cursor, character)
        : undefined;
    if (fence !== undefined) {
      lineHasOnlyIndent = lineIndentStateAfter(source, cursor, fence.end, lineHasOnlyIndent);
      cursor = fence.end;
      continue;
    }
    if (character === "`" && !codeRuns.escapedStarts.has(cursor) && codeRuns.closers.has(cursor)) {
      const closingStart = codeRuns.closers.get(cursor) ?? cursor;
      const end = closingStart + repeatedCharacterLength(source, cursor, "`");
      lineHasOnlyIndent = lineIndentStateAfter(source, cursor, end, lineHasOnlyIndent);
      cursor = end;
      continue;
    }
    if (character === "\\") {
      const runLength = repeatedCharacterLength(source, cursor, "\\");
      const next = cursor + runLength;
      if (runLength % 2 === 1 && (source[next] === "[" || source[next] === "]")) {
        cursor = next + 1;
        lineHasOnlyIndent = false;
        continue;
      }
      cursor = next;
      lineHasOnlyIndent = false;
      continue;
    }
    if (character === "[") {
      nesting += 1;
      if (nesting > LINK_PARSE_MAX_NESTING) {
        return true;
      }
    } else if (character === "]") {
      // A resource suffix closes or rejects the active candidate set. Resetting
      // avoids treating shallow recoverable links as one deeply nested label,
      // while the reported family exceeds the cap before its first close.
      nesting = source[cursor + 1] === "(" ? 0 : Math.max(0, nesting - 1);
    }
    lineHasOnlyIndent = nextLineIndentState(lineHasOnlyIndent, character);
    cursor += 1;
  }
  return false;
}

/**
 * Over-budget label nesting stays literal, while code still uses CommonMark's
 * code-span and fenced-code projection. No link grammar is duplicated here.
 */
function projectCodeAwareLiteral(source: string, codeRuns: CodeRunIndex): string {
  const parts: string[] = [];
  let cursor = 0;
  let normalStart = 0;
  let lineHasOnlyIndent = true;
  while (cursor < source.length) {
    const character = source[cursor];
    let match =
      lineHasOnlyIndent && (character === "`" || character === "~")
        ? fencedCodeProjection(source, cursor, character)
        : undefined;
    if (match === undefined && character === "`" && !codeRuns.escapedStarts.has(cursor)) {
      const closingStart = codeRuns.closers.get(cursor);
      if (closingStart !== undefined) {
        match = inlineCodeProjection(source, cursor, closingStart);
      }
    }
    if (match !== undefined) {
      appendLiteralProjection(parts, source, normalStart, cursor);
      parts.push(match.text);
      lineHasOnlyIndent = lineIndentStateAfter(source, cursor, match.end, lineHasOnlyIndent);
      cursor = match.end;
      normalStart = cursor;
      continue;
    }
    lineHasOnlyIndent = nextLineIndentState(lineHasOnlyIndent, character);
    cursor += 1;
  }
  appendLiteralProjection(parts, source, normalStart, source.length);
  return parts.join("");
}

function appendLiteralProjection(
  parts: string[],
  source: string,
  start: number,
  end: number,
): void {
  if (start === end) {
    return;
  }
  const startsAtLineStart = start === 0 || source[start - 1] === "\n" || source[start - 1] === "\r";
  parts.push(projectNormalMarkdown(source.slice(start, end), startsAtLineStart));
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

function indexInlineCodeRuns(source: string): CodeRunIndex {
  const starts: number[] = [];
  const lengths: number[] = [];
  const escapedStarts = new Set<number>();
  let cursor = 0;
  while (cursor < source.length) {
    if (source[cursor] !== "`") {
      cursor += 1;
      continue;
    }
    const length = repeatedCharacterLength(source, cursor, "`");
    starts.push(cursor);
    lengths.push(length);
    if (isBackslashEscaped(source, cursor)) {
      escapedStarts.add(cursor);
    }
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
  return { closers, escapedStarts };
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
  return text.replace(SLACK_ENTITY_RE, (match, body: string) => {
    const inlines = slackEntityRichTextInlines(match, {});
    if (inlines !== undefined) {
      return inlinesToPlain(inlines);
    }
    // Bare links are parsed as mdast links before the inline entity scanner runs.
    if (!body.includes("|") && isValidLinkUrl(body)) {
      return body;
    }
    return match;
  });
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
