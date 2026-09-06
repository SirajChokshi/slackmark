import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import { joinClassNames, styles } from "../styles.js";
import { safeHref, visibleLinkText } from "../safe-url.js";
import { formatSlackDate } from "./date.js";
import { useViewerClock } from "./use-viewer-clock.js";
import { coreEmojiGlyph } from "./emoji.js";

export type MrkdwnToken =
  | { readonly kind: "text"; readonly value: string }
  | {
      readonly children: readonly MrkdwnToken[];
      readonly kind: "bold" | "italic" | "strike";
    }
  | { readonly kind: "code"; readonly value: string }
  | { readonly kind: "code_block"; readonly value: string }
  | { readonly kind: "emoji"; readonly name: string }
  | { readonly href: string; readonly kind: "link"; readonly label: string }
  | {
      readonly fallback?: string;
      readonly format?: string;
      readonly href?: string;
      readonly id: string;
      readonly kind: "channel" | "date" | "team" | "user" | "usergroup";
    }
  | { readonly kind: "broadcast"; readonly range: string };

const CONTROL_CHARACTERS = new Set(["*", "_", "~", "`", "<", ":"]);
const SLACK_TEXT_CONTROL_CHARACTERS = new Set(["<", ":"]);
const EMOJI_NAME_RE = /^[a-z0-9_+-]{1,64}$/;
const WORD_BASE_CHARACTER_RE = /^[\p{L}\p{N}]$/u;
const MARK_CHARACTER_RE = /^\p{M}$/u;
const COMBINING_ENCLOSING_KEYCAP = 0x20e3;
const EMOJI_VARIATION_SELECTOR = 0xfe0f;
const HIGH_SURROGATE_MIN = 0xd800;
const HIGH_SURROGATE_MAX = 0xdbff;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_MAX = 0xdfff;

function decodeSlackEntities(value: string): string {
  return value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}

function nonEmptyFallback(fallback: string | undefined): string | undefined {
  return fallback === undefined || fallback.length === 0 ? undefined : fallback;
}

function specialToken(contents: string): MrkdwnToken | undefined {
  const decoded = decodeSlackEntities(contents);
  if (decoded.startsWith("@")) {
    // <@U123|label> carries a legacy fallback label after the pipe.
    const [id = "", fallback] = decoded.slice(1).split("|", 2);
    return { id, kind: "user", ...(fallback === undefined ? {} : { fallback }) };
  }
  if (decoded.startsWith("#")) {
    const [id = "", fallback] = decoded.slice(1).split("|", 2);
    return { id, kind: "channel", ...(fallback === undefined ? {} : { fallback }) };
  }
  if (decoded.startsWith("!subteam^")) {
    const [id = "", fallback] = decoded.slice(9).split("|", 2);
    return { id, kind: "usergroup", ...(fallback === undefined ? {} : { fallback }) };
  }
  if (decoded.startsWith("!date^")) {
    const [descriptor = "", fallback] = decoded.slice(6).split("|", 2);
    const [timestamp = "", format = "", href] = descriptor.split("^", 3);
    return {
      id: timestamp,
      kind: "date",
      format,
      ...(fallback === undefined ? {} : { fallback }),
      ...(href === undefined ? {} : { href }),
    };
  }
  if (decoded.startsWith("!")) {
    // <!here|here> style labels are legal; the range before the pipe wins.
    const [range = ""] = decoded.slice(1).split("|", 2);
    if (range === "here" || range === "channel" || range === "everyone") {
      return { kind: "broadcast", range };
    }
  }
  const separator = decoded.indexOf("|");
  if (separator >= 0) {
    return {
      href: decoded.slice(0, separator),
      kind: "link",
      label: decoded.slice(separator + 1),
    };
  }
  if (/^(?:https?:|mailto:)/i.test(decoded)) {
    return { href: decoded, kind: "link", label: decoded };
  }
  return undefined;
}

function findEntityEnd(text: string, cursor: number): number {
  const end = text.indexOf(">", cursor + 1);
  return end < 0 ? text.length : end;
}

function findEntityPipe(text: string, cursor: number, end: number): number {
  let pipe = -1;
  for (let index = cursor + 1; index < end; index += 1) {
    if (text[index] === "|") {
      pipe = index;
    }
  }
  return pipe;
}

function couldBeSpecialToken(text: string, cursor: number, end: number, pipe: number): boolean {
  if (pipe > cursor) {
    return true;
  }
  const start = cursor + 1;
  const first = text[start];
  if (first === "@" || first === "#") {
    return true;
  }
  if (first === "!") {
    return (
      text.startsWith("!subteam^", start) ||
      text.startsWith("!date^", start) ||
      (text.startsWith("!here", start) && start + 5 === end) ||
      (text.startsWith("!channel", start) && start + 8 === end) ||
      (text.startsWith("!everyone", start) && start + 9 === end)
    );
  }
  if (first === "h" || first === "H" || first === "m" || first === "M") {
    const protocol = text.slice(start, Math.min(start + 7, end)).toLowerCase();
    return (
      protocol.startsWith("http:") ||
      protocol.startsWith("https:") ||
      protocol.startsWith("mailto:")
    );
  }
  return false;
}

function codePointStartBefore(text: string, index: number): number {
  const trailing = text.charCodeAt(index - 1);
  const leading = index >= 2 ? text.charCodeAt(index - 2) : -1;
  return trailing >= LOW_SURROGATE_MIN &&
    trailing <= LOW_SURROGATE_MAX &&
    leading >= HIGH_SURROGATE_MIN &&
    leading <= HIGH_SURROGATE_MAX
    ? index - 2
    : index - 1;
}

function isCharacterMatch(codePoint: number, pattern: RegExp): boolean {
  return pattern.test(String.fromCodePoint(codePoint));
}

function isKeycapBase(codePoint: number): boolean {
  return codePoint === 0x23 || codePoint === 0x2a || (codePoint >= 0x30 && codePoint <= 0x39);
}

function isKeycapSequenceAt(text: string, index: number, codePoint: number): boolean {
  if (!isKeycapBase(codePoint)) {
    return false;
  }
  let cursor = index + 1;
  if (text.codePointAt(cursor) === EMOJI_VARIATION_SELECTOR) {
    cursor += 1;
  }
  return text.codePointAt(cursor) === COMBINING_ENCLOSING_KEYCAP;
}

function isKeycapSequenceBefore(text: string, keycapStart: number): boolean {
  let cursor = keycapStart;
  let baseStart = codePointStartBefore(text, cursor);
  let base = text.codePointAt(baseStart);
  if (base === EMOJI_VARIATION_SELECTOR && baseStart > 0) {
    cursor = baseStart;
    baseStart = codePointStartBefore(text, cursor);
    base = text.codePointAt(baseStart);
  }
  return base !== undefined && isKeycapBase(base);
}

function hasWordCharacterAt(text: string, index: number): boolean {
  const codePoint = text.codePointAt(index);
  return (
    codePoint !== undefined &&
    !isKeycapSequenceAt(text, index, codePoint) &&
    (isCharacterMatch(codePoint, WORD_BASE_CHARACTER_RE) ||
      isCharacterMatch(codePoint, MARK_CHARACTER_RE))
  );
}

function hasWordCharacterBefore(text: string, index: number): boolean {
  let cursor = index;
  let skippedMark = false;
  while (cursor > 0) {
    const codePointStart = codePointStartBefore(text, cursor);
    const codePoint = text.codePointAt(codePointStart);
    if (codePoint === undefined) {
      return false;
    }
    if (codePoint === COMBINING_ENCLOSING_KEYCAP && isKeycapSequenceBefore(text, codePointStart)) {
      return false;
    }
    if (isCharacterMatch(codePoint, MARK_CHARACTER_RE)) {
      skippedMark = true;
      cursor = codePointStart;
      continue;
    }
    return isCharacterMatch(codePoint, WORD_BASE_CHARACTER_RE);
  }
  return skippedMark;
}

function nextControl(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    if (CONTROL_CHARACTERS.has(text[index] ?? "")) {
      return index;
    }
  }
  return text.length;
}

function nextSlackTextControl(text: string, from: number, sourceProtection: Uint32Array): number {
  for (let index = from; index < text.length; index += 1) {
    if (
      SLACK_TEXT_CONTROL_CHARACTERS.has(text[index] ?? "") &&
      !isSourceProtected(sourceProtection, index)
    ) {
      return index;
    }
  }
  return text.length;
}

function isSourceProtected(sourceProtection: Uint32Array, index: number): boolean {
  return (
    sourceProtection.length > index + 1 && sourceProtection[index + 1] !== sourceProtection[index]
  );
}

function hasSourceProtection(sourceProtection: Uint32Array, start: number, end: number): boolean {
  return sourceProtection.length > end + 1 && sourceProtection[end + 1] !== sourceProtection[start];
}

function appendSlackTextToken(tokens: MrkdwnToken[], token: MrkdwnToken): void {
  const previous = tokens.at(-1);
  if (previous?.kind === "text" && token.kind === "text") {
    tokens[tokens.length - 1] = { kind: "text", value: previous.value + token.value };
    return;
  }
  tokens.push(token);
}

/**
 * Recognize Slack entities and emoji in already-parsed Markdown text.
 * CommonMark owns formatting and code boundaries; this adapter intentionally
 * does not run the mrkdwn delimiter grammar a second time.
 */
export function tokenizeSlackText(
  text: string,
  sourceProtection: Uint32Array,
): readonly MrkdwnToken[] {
  const tokens: MrkdwnToken[] = [];
  let cursor = 0;
  let entityEnd = -1;
  let entityPipe = -1;
  while (cursor < text.length) {
    const character = text[cursor] ?? "";
    if (character === "<" && !isSourceProtected(sourceProtection, cursor)) {
      if (cursor > entityEnd) {
        entityEnd = findEntityEnd(text, cursor);
        entityPipe = entityEnd < text.length ? findEntityPipe(text, cursor, entityEnd) : -1;
      }
      if (
        entityEnd < text.length &&
        !hasSourceProtection(sourceProtection, cursor, entityEnd) &&
        couldBeSpecialToken(text, cursor, entityEnd, entityPipe)
      ) {
        const token = specialToken(text.slice(cursor + 1, entityEnd));
        if (token !== undefined) {
          appendSlackTextToken(tokens, token);
          cursor = entityEnd + 1;
          continue;
        }
      }
    }

    if (character === ":" && !isSourceProtected(sourceProtection, cursor)) {
      const end = text.indexOf(":", cursor + 1);
      const openBoundaryOk = !hasWordCharacterBefore(text, cursor);
      const closeBoundaryOk = end < 0 || !hasWordCharacterAt(text, end + 1);
      if (
        end > cursor + 1 &&
        end - cursor <= 65 &&
        !hasSourceProtection(sourceProtection, cursor, end) &&
        openBoundaryOk &&
        closeBoundaryOk &&
        EMOJI_NAME_RE.test(text.slice(cursor + 1, end))
      ) {
        appendSlackTextToken(tokens, { kind: "emoji", name: text.slice(cursor + 1, end) });
        cursor = end + 1;
        continue;
      }
    }

    const end = nextSlackTextControl(text, cursor + 1, sourceProtection);
    appendSlackTextToken(tokens, { kind: "text", value: text.slice(cursor, end) });
    cursor = end;
  }
  return tokens;
}

function tokenizeInline(text: string, depth: number): readonly MrkdwnToken[] {
  if (depth > 16) {
    return [{ kind: "text", value: decodeSlackEntities(text) }];
  }

  const tokens: MrkdwnToken[] = [];
  let cursor = 0;
  let entityEnd = -1;
  let entityPipe = -1;
  while (cursor < text.length) {
    if (text.startsWith("```", cursor)) {
      const end = text.indexOf("```", cursor + 3);
      if (end >= 0) {
        tokens.push({
          kind: "code_block",
          value: decodeSlackEntities(text.slice(cursor + 3, end)),
        });
        cursor = end + 3;
        continue;
      }
    }

    const character = text[cursor] ?? "";
    if (character === "`") {
      const end = text.indexOf("`", cursor + 1);
      if (end > cursor + 1) {
        tokens.push({
          kind: "code",
          value: decodeSlackEntities(text.slice(cursor + 1, end)),
        });
        cursor = end + 1;
        continue;
      }
    }

    if (character === "*" || character === "_" || character === "~") {
      const end = text.indexOf(character, cursor + 1);
      if (end > cursor + 1) {
        const kind = character === "*" ? "bold" : character === "_" ? "italic" : "strike";
        tokens.push({
          children: tokenizeInline(text.slice(cursor + 1, end), depth + 1),
          kind,
        });
        cursor = end + 1;
        continue;
      }
    }

    if (character === "<") {
      if (cursor > entityEnd) {
        entityEnd = findEntityEnd(text, cursor);
        entityPipe = entityEnd < text.length ? findEntityPipe(text, cursor, entityEnd) : -1;
      }
      if (entityEnd < text.length && couldBeSpecialToken(text, cursor, entityEnd, entityPipe)) {
        const token = specialToken(text.slice(cursor + 1, entityEnd));
        if (token !== undefined) {
          tokens.push(token);
          cursor = entityEnd + 1;
          continue;
        }
      }
    }

    if (character === ":") {
      const end = text.indexOf(":", cursor + 1);
      const name = end < 0 ? "" : text.slice(cursor + 1, end);
      // Slack shortcodes are delimited :name: tokens, not any colon-separated
      // substring: require non-word boundaries so times/ratios like 12:30:45
      // or 1:2:3 stay literal text.
      const openBoundaryOk = !hasWordCharacterBefore(text, cursor);
      const closeBoundaryOk = end < 0 || !hasWordCharacterAt(text, end + 1);
      if (end > cursor + 1 && openBoundaryOk && closeBoundaryOk && EMOJI_NAME_RE.test(name)) {
        tokens.push({ kind: "emoji", name });
        cursor = end + 1;
        continue;
      }
    }

    const end = nextControl(text, cursor + 1);
    tokens.push({
      kind: "text",
      value: decodeSlackEntities(text.slice(cursor, end)),
    });
    cursor = end;
  }
  return tokens;
}

export function tokenizeMrkdwn(text: string): readonly MrkdwnToken[] {
  return tokenizeInline(text, 0);
}

interface TokenViewProps {
  readonly suppressLinks?: boolean | undefined;
  readonly token: MrkdwnToken;
}

export function MrkdwnTokenView({ suppressLinks = false, token }: TokenViewProps): ReactNode {
  const clock = useViewerClock();
  const { resolvers } = useBlockKitContext();
  switch (token.kind) {
    case "text":
      return token.value;
    case "bold":
      return (
        <strong {...stylex.props(styles.bold)}>
          {token.children.map((child, index) => (
            <MrkdwnTokenView
              key={`${child.kind}-${String(index)}`}
              suppressLinks={suppressLinks}
              token={child}
            />
          ))}
        </strong>
      );
    case "italic":
      return (
        <em {...stylex.props(styles.italic)}>
          {token.children.map((child, index) => (
            <MrkdwnTokenView
              key={`${child.kind}-${String(index)}`}
              suppressLinks={suppressLinks}
              token={child}
            />
          ))}
        </em>
      );
    case "strike":
      return (
        <s {...stylex.props(styles.strike)}>
          {token.children.map((child, index) => (
            <MrkdwnTokenView
              key={`${child.kind}-${String(index)}`}
              suppressLinks={suppressLinks}
              token={child}
            />
          ))}
        </s>
      );
    case "code":
      return <code {...stylex.props(styles.inlineCode)}>{token.value}</code>;
    case "code_block":
      return <pre {...stylex.props(styles.pre)}>{token.value}</pre>;
    case "emoji":
      return (
        <span aria-label={`:${token.name}:`} role="img">
          {resolvers.emoji?.(token.name) ?? coreEmojiGlyph(token.name) ?? `:${token.name}:`}
        </span>
      );
    case "link": {
      const href = suppressLinks ? undefined : safeHref(token.href);
      const label = visibleLinkText(token.label, token.href);
      return href === undefined ? (
        label
      ) : (
        <a {...stylex.props(styles.link)} href={href} rel="noreferrer">
          {label}
        </a>
      );
    }
    case "user":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.user?.(token.id) ?? nonEmptyFallback(token.fallback) ?? token.id}
        </span>
      );
    case "channel":
      return (
        <span {...stylex.props(styles.mention)}>
          #{resolvers.channel?.(token.id) ?? nonEmptyFallback(token.fallback) ?? token.id}
        </span>
      );
    case "usergroup":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.usergroup?.(token.id) ?? nonEmptyFallback(token.fallback) ?? token.id}
        </span>
      );
    case "team":
      return (
        <span {...stylex.props(styles.mention)}>@{resolvers.team?.(token.id) ?? token.id}</span>
      );
    case "broadcast":
      return <span {...stylex.props(styles.broadcastMention)}>@{token.range}</span>;
    case "date": {
      const seconds = Number(token.id);
      const fallback = nonEmptyFallback(token.fallback);
      const content = Number.isFinite(seconds)
        ? (resolvers.date?.(seconds, token.format ?? "") ??
          formatSlackDate(seconds, token.format ?? "", fallback, clock))
        : (fallback ?? token.id);
      const href = suppressLinks ? undefined : safeHref(token.href);
      return href === undefined ? (
        <span data-date suppressHydrationWarning>
          {content}
        </span>
      ) : (
        <a
          {...stylex.props(styles.link)}
          data-date
          href={href}
          rel="noreferrer"
          suppressHydrationWarning
        >
          {content}
        </a>
      );
    }
  }
  return assertNever(token);
}

export interface MrkdwnProps {
  readonly className?: string | undefined;
  /**
   * Render as a `<span>` instead of a `<div>`. Markdown list items need this
   * so the label stays on the same line as the bullet / checkbox / ordered
   * marker; a block div would force a wrap under the marker.
   */
  readonly inline?: boolean | undefined;
  readonly text: string;
}

export function Mrkdwn({ className, inline = false, text }: MrkdwnProps): ReactElement {
  const sx = stylex.props(styles.text);
  const props = { ...sx, className: joinClassNames(sx.className, className) };
  const children = tokenizeMrkdwn(text).map((token, index) => (
    <MrkdwnTokenView key={`${token.kind}-${String(index)}`} token={token} />
  ));
  return inline ? <span {...props}>{children}</span> : <div {...props}>{children}</div>;
}
