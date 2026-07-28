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
    const raw = slackEntitiesToPlain(parts.join(""))
      .replace(/!\[([^\]]{0,200})\]\([^)]{0,3000}\)/g, "$1")
      .replace(/\[([^\]]{0,200})\]\([^)]{0,3000}\)/g, "$1")
      // `#` and `>` are markup only at the start of a line. Stripping them
      // everywhere also ate the `#` of a channel reference and the `>` closing
      // every Slack entity.
      .replace(/^[ \t]*#{1,6}[ \t]*/gm, "")
      .replace(/^[ \t]*>[ \t]?/gm, "")
      .replace(/[*_`~]/g, "")
      // A backslash escape is markup: the reader should see the character, not
      // the backslash that stopped markdown from acting on it.
      .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1")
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
  return text.replace(/<([^<>]{1,3000})>/g, (_match, body: string) => {
    const [target, label] = splitOnce(body, "|");
    if (target.startsWith("@")) {
      return `@${target.slice(1)}`;
    }
    if (target.startsWith("#")) {
      return `#${target.slice(1)}`;
    }
    if (target.startsWith("!")) {
      return specialToPlain(target.slice(1), label);
    }
    // A link: Slack shows the label when there is one, else the bare URL.
    return label ?? target;
  });
}

/** `<!here>`, `<!subteam^S1|@x>`, `<!date^…|fallback>` and friends. */
function specialToPlain(command: string, label: string | undefined): string {
  const [name, argument] = splitOnce(command, "^");
  if (name === "subteam") {
    return `@${argument ?? ""}`;
  }
  if (name === "date") {
    return label ?? command;
  }
  return `@${name}`;
}

function splitOnce(value: string, separator: string): [string, string | undefined] {
  const index = value.indexOf(separator);
  if (index === -1) {
    return [value, undefined];
  }
  return [value.slice(0, index), value.slice(index + separator.length)];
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
