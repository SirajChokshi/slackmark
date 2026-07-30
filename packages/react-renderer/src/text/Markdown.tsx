import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { styles } from "../styles.js";
import { decodeSlackEntities, MrkdwnTokens, tokenizeMrkdwn } from "./Mrkdwn.js";
import type { MrkdwnToken } from "./Mrkdwn.js";

type MarkdownBlockToken =
  | { readonly kind: "code"; readonly language?: string; readonly text: string }
  | { readonly kind: "divider" }
  | { readonly kind: "heading"; readonly level: number; readonly text: string }
  | {
      readonly items: readonly {
        readonly checked?: boolean;
        readonly task: boolean;
        readonly text: string;
      }[];
      readonly kind: "list";
      readonly ordered: boolean;
    }
  | { readonly kind: "paragraph" | "quote"; readonly text: string }
  | {
      readonly headers: readonly string[];
      readonly kind: "table";
      readonly rows: readonly (readonly string[])[];
    };

type MarkdownStyleKind = "bold" | "italic" | "strike";

interface MarkdownDelimiter {
  readonly kind: MarkdownStyleKind;
  readonly marker: string;
}

interface MarkdownInlineMatch {
  readonly end: number;
  readonly token: MrkdwnToken;
}

const INLINE_CODE_LINE_ENDING_RE = /\r\n?|\n/g;
const INLINE_CODE_NON_SPACE_RE = /[^ ]/;
const MARKDOWN_LINK_DESTINATION_RE = /^https?:\/\/[^\s]+$/i;
const MARKDOWN_INLINE_CONTROLS = new Set(["\\", "*", "_", "~", "`", "["]);
const MAX_INLINE_DEPTH = 16;

function isDivider(line: string): boolean {
  const trimmed = line.trim();
  return trimmed === "---" || trimmed === "***" || trimmed === "___";
}

function isTableDivider(line: string): boolean {
  const cells = tableCells(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function tableCells(line: string): readonly string[] {
  const trimmed = line.trim();
  const cells: string[] = [];
  let cellStart = 0;
  for (let index = 0; index < trimmed.length; index += 1) {
    if (trimmed[index] === "|" && !isBackslashEscaped(trimmed, index)) {
      cells.push(trimmed.slice(cellStart, index));
      cellStart = index + 1;
    }
  }
  cells.push(trimmed.slice(cellStart));
  if (trimmed.startsWith("|")) {
    cells.shift();
  }
  if (trimmed.endsWith("|") && !isBackslashEscaped(trimmed, trimmed.length - 1)) {
    cells.pop();
  }
  return cells.map((cell) => cell.trim());
}

function hasUnescapedPipe(line: string): boolean {
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === "|" && !isBackslashEscaped(line, index)) {
      return true;
    }
  }
  return false;
}

function listItem(line: string):
  | {
      readonly checked?: boolean;
      readonly ordered: boolean;
      readonly task: boolean;
      readonly text: string;
    }
  | undefined {
  const task = /^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/.exec(line);
  if (task !== null) {
    return {
      checked: (task[1] ?? "").toLowerCase() === "x",
      ordered: false,
      task: true,
      text: task[2] ?? "",
    };
  }
  const bullet = /^\s*[-*+]\s+(.+)$/.exec(line);
  if (bullet !== null) {
    return { ordered: false, task: false, text: bullet[1] ?? "" };
  }
  const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
  if (ordered !== null) {
    return { ordered: true, task: false, text: ordered[1] ?? "" };
  }
  return undefined;
}

export function tokenizeMarkdown(markdown: string): readonly MarkdownBlockToken[] {
  const lines = markdown.split("\n");
  const tokens: MarkdownBlockToken[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim().length === 0) {
      index += 1;
      continue;
    }
    if (line.trimStart().startsWith("```")) {
      const language = line.trim().slice(3).trim();
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").trimStart().startsWith("```")) {
        body.push(lines[index] ?? "");
        index += 1;
      }
      index += index < lines.length ? 1 : 0;
      tokens.push({
        kind: "code",
        text: body.join("\n"),
        ...(language.length === 0 ? {} : { language }),
      });
      continue;
    }
    if (
      hasUnescapedPipe(line) &&
      index + 1 < lines.length &&
      isTableDivider(lines[index + 1] ?? "")
    ) {
      const headers = tableCells(line);
      const rows: (readonly string[])[] = [];
      index += 2;
      while (index < lines.length && hasUnescapedPipe(lines[index] ?? "")) {
        rows.push(tableCells(lines[index] ?? ""));
        index += 1;
      }
      tokens.push({ headers, kind: "table", rows });
      continue;
    }
    if (isDivider(line)) {
      tokens.push({ kind: "divider" });
      index += 1;
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading !== null) {
      tokens.push({
        kind: "heading",
        level: (heading[1] ?? "#").length,
        text: heading[2] ?? "",
      });
      index += 1;
      continue;
    }
    const firstItem = listItem(line);
    if (firstItem !== undefined) {
      const items = [firstItem];
      index += 1;
      while (index < lines.length) {
        const next = listItem(lines[index] ?? "");
        if (next === undefined || next.ordered !== firstItem.ordered) {
          break;
        }
        items.push(next);
        index += 1;
      }
      tokens.push({ items, kind: "list", ordered: firstItem.ordered });
      continue;
    }
    if (line.trimStart().startsWith(">")) {
      const quote: string[] = [];
      while (index < lines.length && (lines[index] ?? "").trimStart().startsWith(">")) {
        quote.push((lines[index] ?? "").trimStart().replace(/^>\s?/, ""));
        index += 1;
      }
      tokens.push({ kind: "quote", text: quote.join("\n") });
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && (lines[index] ?? "").trim().length > 0) {
      const next = lines[index] ?? "";
      if (
        next.trimStart().startsWith("```") ||
        isDivider(next) ||
        /^(#{1,6})\s+/.test(next) ||
        listItem(next) !== undefined ||
        next.trimStart().startsWith(">")
      ) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }
    tokens.push({ kind: "paragraph", text: paragraph.join("\n") });
  }
  return tokens;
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

function isBackslashEscaped(text: string, start: number): boolean {
  let backslashes = 0;
  for (let index = start - 1; index >= 0 && text[index] === "\\"; index -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function repeatedCharacterLength(text: string, start: number, character: string): number {
  let cursor = start;
  while (text[cursor] === character) {
    cursor += 1;
  }
  return cursor - start;
}

function nextMarkdownControl(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    if (MARKDOWN_INLINE_CONTROLS.has(text[index] ?? "")) {
      return index;
    }
  }
  return text.length;
}

function appendMarkdownToken(tokens: MrkdwnToken[], token: MrkdwnToken): void {
  const previous = tokens.at(-1);
  if (previous?.kind === "text" && token.kind === "text") {
    tokens[tokens.length - 1] = {
      kind: "text",
      value: previous.value + token.value,
    };
    return;
  }
  tokens.push(token);
}

function markdownDelimiterAt(text: string, start: number): MarkdownDelimiter | undefined {
  const pair = text.slice(start, start + 2);
  if (pair === "**" || pair === "__") {
    return { kind: "bold", marker: pair };
  }
  if (pair === "~~") {
    return { kind: "strike", marker: pair };
  }
  switch (text[start]) {
    case "*":
      return { kind: "bold", marker: "*" };
    case "_":
      return { kind: "italic", marker: "_" };
    case "~":
      return { kind: "strike", marker: "~" };
    default:
      return undefined;
  }
}

function findClosingDelimiter(text: string, from: number, marker: string): number {
  let cursor = from;
  while (cursor < text.length) {
    const candidate = text.indexOf(marker, cursor);
    if (candidate < 0) {
      return -1;
    }
    if (!isBackslashEscaped(text, candidate)) {
      return candidate;
    }
    cursor = candidate + marker.length;
  }
  return -1;
}

function inlineCodeAt(text: string, start: number): MarkdownInlineMatch | undefined {
  const fenceLength = repeatedCharacterLength(text, start, "`");
  let cursor = start + fenceLength;
  while (cursor < text.length) {
    const candidate = text.indexOf("`", cursor);
    if (candidate < 0) {
      return undefined;
    }
    const candidateLength = repeatedCharacterLength(text, candidate, "`");
    if (candidateLength === fenceLength) {
      const raw = text
        .slice(start + fenceLength, candidate)
        .replace(INLINE_CODE_LINE_ENDING_RE, " ");
      const padded = raw.startsWith(" ") && raw.endsWith(" ") && INLINE_CODE_NON_SPACE_RE.test(raw);
      return {
        end: candidate + fenceLength,
        token: {
          kind: "code",
          value: decodeSlackEntities(padded ? raw.slice(1, -1) : raw),
        },
      };
    }
    cursor = candidate + candidateLength;
  }
  return undefined;
}

function findUnescapedCharacter(text: string, from: number, character: string): number {
  let cursor = from;
  while (cursor < text.length) {
    const candidate = text.indexOf(character, cursor);
    if (candidate < 0) {
      return -1;
    }
    if (!isBackslashEscaped(text, candidate)) {
      return candidate;
    }
    cursor = candidate + 1;
  }
  return -1;
}

function unescapeMarkdownPunctuation(text: string): string {
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const character = text[cursor] ?? "";
    const escaped = text[cursor + 1];
    if (character === "\\" && escaped !== undefined && isAsciiPunctuation(escaped)) {
      parts.push(escaped);
      cursor += 2;
    } else {
      parts.push(character);
      cursor += 1;
    }
  }
  return decodeSlackEntities(parts.join(""));
}

function markdownLinkAt(text: string, start: number): MarkdownInlineMatch | undefined {
  const labelEnd = findUnescapedCharacter(text, start + 1, "]");
  if (labelEnd < 0 || text[labelEnd + 1] !== "(") {
    return undefined;
  }
  const destinationStart = labelEnd + 2;
  const destinationEnd = findUnescapedCharacter(text, destinationStart, ")");
  if (destinationEnd < 0) {
    return undefined;
  }
  const href = decodeSlackEntities(text.slice(destinationStart, destinationEnd));
  if (!MARKDOWN_LINK_DESTINATION_RE.test(href)) {
    return undefined;
  }
  return {
    end: destinationEnd + 1,
    token: {
      href,
      kind: "link",
      label: unescapeMarkdownPunctuation(text.slice(start + 1, labelEnd)),
    },
  };
}

function tokenizeMarkdownInline(text: string, depth = 0): readonly MrkdwnToken[] {
  if (depth > MAX_INLINE_DEPTH) {
    return tokenizeMrkdwn(unescapeMarkdownPunctuation(text));
  }

  const tokens: MrkdwnToken[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const character = text[cursor] ?? "";
    const escaped = text[cursor + 1];
    if (character === "\\" && escaped !== undefined && isAsciiPunctuation(escaped)) {
      appendMarkdownToken(tokens, { kind: "text", value: escaped });
      cursor += 2;
      continue;
    }
    if (character === "`") {
      const code = inlineCodeAt(text, cursor);
      if (code !== undefined) {
        appendMarkdownToken(tokens, code.token);
        cursor = code.end;
        continue;
      }
    }
    const delimiter = markdownDelimiterAt(text, cursor);
    if (delimiter !== undefined) {
      const contentStart = cursor + delimiter.marker.length;
      const end = findClosingDelimiter(text, contentStart, delimiter.marker);
      if (end > contentStart) {
        appendMarkdownToken(tokens, {
          children: tokenizeMarkdownInline(text.slice(contentStart, end), depth + 1),
          kind: delimiter.kind,
        });
        cursor = end + delimiter.marker.length;
        continue;
      }
    }
    if (character === "[") {
      const link = markdownLinkAt(text, cursor);
      if (link !== undefined) {
        appendMarkdownToken(tokens, link.token);
        cursor = link.end;
        continue;
      }
    }

    const end = nextMarkdownControl(text, cursor + 1);
    for (const token of tokenizeMrkdwn(text.slice(cursor, end))) {
      appendMarkdownToken(tokens, token);
    }
    cursor = end;
  }
  return tokens;
}

function headingStyle(level: number): stylex.StyleXStyles {
  if (level <= 1) {
    return styles.heading1;
  }
  if (level === 2) {
    return styles.heading2;
  }
  if (level === 3) {
    return styles.heading3;
  }
  return styles.heading4;
}

interface MarkdownTokenViewProps {
  readonly token: MarkdownBlockToken;
}

function MarkdownTokenView({ token }: MarkdownTokenViewProps): ReactElement {
  switch (token.kind) {
    case "paragraph":
      return <MrkdwnTokens tokens={tokenizeMarkdownInline(token.text)} />;
    case "quote":
      return (
        <blockquote {...stylex.props(styles.quote)}>
          <MrkdwnTokens tokens={tokenizeMarkdownInline(token.text)} />
        </blockquote>
      );
    case "heading":
      return (
        <div {...stylex.props(styles.heading, headingStyle(token.level))}>
          <MrkdwnTokens tokens={tokenizeMarkdownInline(token.text)} />
        </div>
      );
    case "divider":
      return <hr {...stylex.props(styles.divider)} />;
    case "code":
      return (
        <pre {...stylex.props(styles.pre)} data-language={token.language}>
          {token.text}
        </pre>
      );
    case "list": {
      const children: ReactNode = token.items.map((item, index) => {
        const itemStyle = token.ordered
          ? styles.listItemOrdered
          : item.task
            ? styles.listItemTask
            : [styles.listItemBullet, styles.listBullet];
        return (
          <li {...stylex.props(itemStyle)} key={`${item.text}-${String(index)}`}>
            {item.task ? (
              <span {...stylex.props(styles.listTaskCheckbox)}>
                <input checked={item.checked} disabled readOnly type="checkbox" />
              </span>
            ) : null}
            <MrkdwnTokens inline tokens={tokenizeMarkdownInline(item.text)} />
          </li>
        );
      });
      return token.ordered ? (
        <ol {...stylex.props(styles.list, styles.listOrdered)}>{children}</ol>
      ) : (
        <ul {...stylex.props(styles.list)}>{children}</ul>
      );
    }
    case "table":
      return (
        <div {...stylex.props(styles.tableScroller)}>
          <table {...stylex.props(styles.table)}>
            <thead>
              <tr>
                {token.headers.map((header, index) => (
                  <th
                    {...stylex.props(
                      styles.tableCell,
                      styles.tableHeader,
                      index === 0 && styles.tableCellFirstColumn,
                    )}
                    key={`${header}-${String(index)}`}
                    scope="col"
                  >
                    <MrkdwnTokens tokens={tokenizeMarkdownInline(header)} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {token.rows.map((row, rowIndex) => (
                <tr key={`row-${String(rowIndex)}`}>
                  {row.map((cell, cellIndex) => (
                    <td
                      {...stylex.props(
                        styles.tableCell,
                        cellIndex === 0 && styles.tableCellFirstColumn,
                      )}
                      key={`${cell}-${String(cellIndex)}`}
                    >
                      <MrkdwnTokens tokens={tokenizeMarkdownInline(cell)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
  return assertNever(token);
}

export interface MarkdownProps {
  readonly markdown: string;
}

export function Markdown({ markdown }: MarkdownProps): ReactElement {
  return (
    <div {...stylex.props(styles.markdown)}>
      {tokenizeMarkdown(markdown).map((token, index) => (
        <MarkdownTokenView key={`${token.kind}-${String(index)}`} token={token} />
      ))}
    </div>
  );
}
