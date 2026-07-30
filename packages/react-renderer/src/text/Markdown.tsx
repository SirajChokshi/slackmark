import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { styles } from "../styles.js";
import { Mrkdwn } from "./Mrkdwn.js";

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

function isDivider(line: string): boolean {
  const trimmed = line.trim();
  return trimmed === "---" || trimmed === "***" || trimmed === "___";
}

function isTableDivider(line: string): boolean {
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function tableCells(line: string): readonly string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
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
    if (line.includes("|") && index + 1 < lines.length && isTableDivider(lines[index + 1] ?? "")) {
      const headers = tableCells(line);
      const rows: (readonly string[])[] = [];
      index += 2;
      while (index < lines.length && (lines[index] ?? "").includes("|")) {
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

function gfmInlineToMrkdwn(value: string): string {
  const linked = value.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "<$2|$1>");
  let mrkdwn = "";
  let cursor = 0;
  while (cursor < linked.length) {
    const character = linked[cursor] ?? "";
    const following = linked[cursor + 1];
    if (character === "\\" && following !== undefined) {
      mrkdwn += character;
      mrkdwn += following;
      cursor += 2;
      continue;
    }
    if ((character === "*" || character === "_") && following === character) {
      mrkdwn += "*";
      cursor += 2;
      continue;
    }
    if (character === "~" && following === "~") {
      mrkdwn += "~";
      cursor += 2;
      continue;
    }
    mrkdwn += character;
    cursor += 1;
  }
  return mrkdwn;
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
      return <Mrkdwn source="markdown" text={gfmInlineToMrkdwn(token.text)} />;
    case "quote":
      return (
        <blockquote {...stylex.props(styles.quote)}>
          <Mrkdwn source="markdown" text={gfmInlineToMrkdwn(token.text)} />
        </blockquote>
      );
    case "heading":
      return (
        <div {...stylex.props(styles.heading, headingStyle(token.level))}>
          <Mrkdwn source="markdown" text={gfmInlineToMrkdwn(token.text)} />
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
            <Mrkdwn inline source="markdown" text={gfmInlineToMrkdwn(item.text)} />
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
                    <Mrkdwn source="markdown" text={gfmInlineToMrkdwn(header)} />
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
                      <Mrkdwn source="markdown" text={gfmInlineToMrkdwn(cell)} />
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
