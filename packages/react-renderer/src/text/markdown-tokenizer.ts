export type MarkdownBlockToken =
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

/**
 * Legacy public block-token adapter. Markdown rendering uses canonical mdast,
 * while this function intentionally preserves the tokenizer contract from main.
 */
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
