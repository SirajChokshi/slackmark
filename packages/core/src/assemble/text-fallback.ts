import { isValidLinkUrl, slackEntityRichTextInlines } from "../adapters/inline.js";
import type { Block, RichTextElement, RichTextInline } from "../blocks/types.js";
import type { PlainTextRenderer } from "../types.js";

const SLACK_ENTITY_RE = /(?<!<)<([^<>]{1,3000})>(?!>)/g;
// Match escapes before style markers so escaped punctuation remains literal.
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

interface BalancedScan {
  readonly closed: boolean;
  readonly end: number;
}

type LinkSuffixScan = { readonly valid: false } | { readonly end: number; readonly valid: true };

interface LinkWhitespaceScan {
  readonly consumed: boolean;
  readonly end: number;
  readonly valid: boolean;
}

type ProjectionMode = "document" | "inline";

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

/**
 * Project the Markdown subset emitted in `markdown` blocks. Code and image alt
 * text are literal regions; normal regions retain the established lightweight
 * projection. Every cursor only moves forward, including malformed input.
 */
function projectNotificationMarkdown(source: string): string {
  return projectMarkdown(source, "document").replace(WHITESPACE_RE, " ").trim();
}

function projectInlineMarkdown(source: string): string {
  return projectMarkdown(source, "inline");
}

function projectMarkdown(source: string, mode: ProjectionMode): string {
  const parts: string[] = [];
  const inlineCodeClosers = indexInlineCodeClosers(source);
  const labelledLinks =
    mode === "document" ? indexLabelledLinks(source, inlineCodeClosers) : undefined;
  let cursor = 0;
  let normalStart = 0;
  let lineHasOnlyIndent = mode === "document";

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
    } else if (mode === "document" && character === "[") {
      match = labelledLinks?.get(cursor);
    } else if (
      mode === "document" &&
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
      appendNormalProjection(parts, source, normalStart, cursor, mode);
      parts.push(match.text);
      lineHasOnlyIndent = lineIndentStateAfter(source, cursor, match.end, lineHasOnlyIndent);
      cursor = match.end;
      normalStart = cursor;
      continue;
    }

    lineHasOnlyIndent = nextLineIndentState(lineHasOnlyIndent, character);
    cursor += 1;
  }

  appendNormalProjection(parts, source, normalStart, source.length, mode);
  return parts.join("");
}

function appendNormalProjection(
  parts: string[],
  source: string,
  start: number,
  end: number,
  mode: ProjectionMode,
): void {
  if (start === end) {
    return;
  }
  const text = source.slice(start, end);
  if (mode === "inline") {
    parts.push(projectInlineMarkdownText(text));
    return;
  }
  const startsAtLineStart = start === 0 || source[start - 1] === "\n" || source[start - 1] === "\r";
  parts.push(projectNormalMarkdown(text, startsAtLineStart));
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

  const destination = scanBalancedParentheses(source, cursor);
  if (!destination.closed) {
    return destination.end;
  }
  return { end: destination.end, text: altParts.join("") };
}

/**
 * Pair brackets once, then validate non-overlapping link suffixes in source
 * order. A malformed suffix stops at the next indexed candidate so recovery
 * can retain that candidate without rescanning an attacker-controlled tail.
 */
function indexLabelledLinks(
  source: string,
  inlineCodeClosers: ReadonlyMap<number, number>,
): ReadonlyMap<number, ProjectionMatch> {
  const bracketPairs = indexBracketPairs(source, inlineCodeClosers);
  const candidateStarts = new Set<number>();
  for (const [start, labelEnd] of bracketPairs) {
    if (source[start - 1] !== "!" && source[labelEnd + 1] === "(") {
      candidateStarts.add(start);
    }
  }

  const links = new Map<number, ProjectionMatch>();
  let coveredUntil = 0;
  for (let start = 0; start < source.length; start += 1) {
    if (start < coveredUntil || !candidateStarts.has(start)) {
      continue;
    }
    const labelEnd = bracketPairs.get(start);
    if (labelEnd === undefined) {
      continue;
    }
    const suffix = scanLinkSuffix(source, labelEnd + 1, candidateStarts);
    if (!suffix.valid) {
      continue;
    }
    links.set(start, {
      end: suffix.end,
      text: projectInlineMarkdown(source.slice(start + 1, labelEnd)),
    });
    coveredUntil = suffix.end;
    start = suffix.end - 1;
  }
  return links;
}

function indexBracketPairs(
  source: string,
  inlineCodeClosers: ReadonlyMap<number, number>,
): ReadonlyMap<number, number> {
  const openings: number[] = [];
  const pairs = new Map<number, number>();
  let cursor = 0;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "\\" && cursor + 1 < source.length) {
      cursor += 2;
      continue;
    }
    if (character === "`") {
      const closingStart = inlineCodeClosers.get(cursor);
      if (closingStart !== undefined) {
        cursor = closingStart + repeatedCharacterLength(source, cursor, "`");
        continue;
      }
    }
    if (character === "[") {
      openings.push(cursor);
    } else if (character === "]") {
      const opening = openings.pop();
      if (opening !== undefined) {
        pairs.set(opening, cursor);
      }
    }
    cursor += 1;
  }
  return pairs;
}

function scanLinkSuffix(
  source: string,
  start: number,
  candidateStarts: ReadonlySet<number>,
): LinkSuffixScan {
  const leading = scanLinkWhitespace(source, start + 1);
  if (!leading.valid) {
    return { valid: false };
  }
  const cursor = leading.end;
  const character = source[cursor];
  if (character === ")") {
    return { end: cursor + 1, valid: true };
  }
  if (character === "<") {
    const angleEnd = scanAngleDestination(source, cursor, candidateStarts);
    return angleEnd === undefined
      ? { valid: false }
      : scanAfterLinkDestination(source, angleEnd, candidateStarts);
  }
  return scanUnbracketedDestination(source, cursor, candidateStarts);
}

function scanAngleDestination(
  source: string,
  start: number,
  candidateStarts: ReadonlySet<number>,
): number | undefined {
  let cursor = start + 1;
  while (cursor < source.length) {
    if (candidateStarts.has(cursor)) {
      return undefined;
    }
    const character = source[cursor] ?? "";
    if (
      character === "\\" &&
      cursor + 1 < source.length &&
      isAsciiPunctuation(source[cursor + 1] ?? "")
    ) {
      cursor += 2;
      continue;
    }
    if (character === "\r" || character === "\n" || character === "<") {
      return undefined;
    }
    if (character === ">") {
      return cursor + 1;
    }
    cursor += 1;
  }
  return undefined;
}

function scanUnbracketedDestination(
  source: string,
  start: number,
  candidateStarts: ReadonlySet<number>,
): LinkSuffixScan {
  let parenthesisDepth = 0;
  let cursor = start;
  while (cursor < source.length) {
    if (candidateStarts.has(cursor)) {
      return { valid: false };
    }
    const character = source[cursor] ?? "";
    if (
      character === "\\" &&
      cursor + 1 < source.length &&
      isAsciiPunctuation(source[cursor + 1] ?? "")
    ) {
      cursor += 2;
      continue;
    }
    if (isLinkWhitespace(character)) {
      return parenthesisDepth === 0
        ? scanAfterLinkDestination(source, cursor, candidateStarts)
        : { valid: false };
    }
    if (isAsciiControl(character)) {
      return { valid: false };
    }
    if (character === "(") {
      parenthesisDepth += 1;
    } else if (character === ")") {
      if (parenthesisDepth === 0) {
        return { end: cursor + 1, valid: true };
      }
      parenthesisDepth -= 1;
    }
    cursor += 1;
  }
  return { valid: false };
}

function scanAfterLinkDestination(
  source: string,
  start: number,
  candidateStarts: ReadonlySet<number>,
): LinkSuffixScan {
  if (source[start] === ")") {
    return { end: start + 1, valid: true };
  }
  const whitespace = scanLinkWhitespace(source, start);
  if (!whitespace.valid || !whitespace.consumed) {
    return { valid: false };
  }
  const cursor = whitespace.end;
  if (source[cursor] === ")") {
    return { end: cursor + 1, valid: true };
  }
  return isLinkTitleOpener(source[cursor])
    ? scanLinkTitle(source, cursor, candidateStarts)
    : { valid: false };
}

function scanLinkTitle(
  source: string,
  start: number,
  candidateStarts: ReadonlySet<number>,
): LinkSuffixScan {
  const opener = source[start];
  const closer = opener === "(" ? ")" : opener;
  let afterLineEndingOnlyWhitespace = false;
  let parenthesisDepth = 0;
  let cursor = start + 1;
  while (cursor < source.length) {
    if (candidateStarts.has(cursor)) {
      return { valid: false };
    }
    const character = source[cursor] ?? "";
    if (
      character === "\\" &&
      cursor + 1 < source.length &&
      isAsciiPunctuation(source[cursor + 1] ?? "")
    ) {
      afterLineEndingOnlyWhitespace = false;
      cursor += 2;
      continue;
    }
    if (opener === "(" && character === "(") {
      parenthesisDepth += 1;
      afterLineEndingOnlyWhitespace = false;
      cursor += 1;
      continue;
    }
    if (opener === "(" && character === ")" && parenthesisDepth > 0) {
      parenthesisDepth -= 1;
      afterLineEndingOnlyWhitespace = false;
      cursor += 1;
      continue;
    }
    if (character === closer) {
      const trailing = scanLinkWhitespace(source, cursor + 1);
      return trailing.valid && source[trailing.end] === ")"
        ? { end: trailing.end + 1, valid: true }
        : { valid: false };
    }
    if (character === "\r" || character === "\n") {
      if (afterLineEndingOnlyWhitespace) {
        return { valid: false };
      }
      afterLineEndingOnlyWhitespace = true;
      cursor += character === "\r" && source[cursor + 1] === "\n" ? 2 : 1;
      continue;
    }
    if (afterLineEndingOnlyWhitespace && (character === " " || character === "\t")) {
      cursor += 1;
      continue;
    }
    afterLineEndingOnlyWhitespace = false;
    cursor += 1;
  }
  return { valid: false };
}

function scanLinkWhitespace(source: string, start: number): LinkWhitespaceScan {
  let consumed = false;
  let lineEndings = 0;
  let cursor = start;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === " " || character === "\t") {
      consumed = true;
      cursor += 1;
      continue;
    }
    if (character === "\r" || character === "\n") {
      consumed = true;
      lineEndings += 1;
      if (lineEndings > 1) {
        return { consumed, end: cursor, valid: false };
      }
      cursor += character === "\r" && source[cursor + 1] === "\n" ? 2 : 1;
      continue;
    }
    break;
  }
  return { consumed, end: cursor, valid: true };
}

function isLinkTitleOpener(character: string | undefined): boolean {
  return character === '"' || character === "'" || character === "(";
}

function isLinkWhitespace(character: string): boolean {
  return character === " " || character === "\t" || character === "\r" || character === "\n";
}

function isAsciiControl(character: string): boolean {
  const code = character.charCodeAt(0);
  return code < 32 || code === 127;
}

function isAsciiPunctuation(character: string): boolean {
  const code = character.charCodeAt(0);
  return (
    (code >= 33 && code <= 47) ||
    (code >= 58 && code <= 64) ||
    (code >= 91 && code <= 96) ||
    (code >= 123 && code <= 126)
  );
}

function scanBalancedParentheses(source: string, start: number): BalancedScan {
  let depth = 1;
  let cursor = start + 1;
  while (cursor < source.length) {
    const character = source[cursor] ?? "";
    if (character === "\\" && cursor + 1 < source.length) {
      cursor += 2;
      continue;
    }
    if (character === "\r" || character === "\n") {
      return { closed: false, end: cursor };
    }
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth === 0) {
        return { closed: true, end: cursor + 1 };
      }
    }
    cursor += 1;
  }
  return { closed: false, end: cursor };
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
 * Index the next equal-length backtick run once. Escapes only disqualify an
 * opener; once a code span starts, backslashes do not escape its closing fence.
 * Looking ahead from every malformed opener would be quadratic on
 * attacker-controlled Markdown.
 */
function indexInlineCodeClosers(source: string): ReadonlyMap<number, number> {
  const starts: number[] = [];
  const lengths: number[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    if (source[cursor] !== "`") {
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
