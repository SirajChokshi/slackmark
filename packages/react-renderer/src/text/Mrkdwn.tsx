import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import { joinClassNames, styles } from "../styles.js";

export type MrkdwnToken =
  | { readonly kind: "text"; readonly value: string }
  | {
      readonly children: readonly MrkdwnToken[];
      readonly kind: "bold" | "italic" | "strike";
    }
  | { readonly kind: "code"; readonly value: string }
  | { readonly kind: "code_block"; readonly value: string }
  | { readonly href: string; readonly kind: "link"; readonly label: string }
  | {
      readonly fallback?: string;
      readonly format?: string;
      readonly id: string;
      readonly kind: "channel" | "date" | "team" | "user" | "usergroup";
    }
  | { readonly kind: "broadcast"; readonly range: string };

const CONTROL_CHARACTERS = new Set(["*", "_", "~", "`", "<"]);

function decodeSlackEntities(value: string): string {
  return value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}

function specialToken(contents: string): MrkdwnToken | undefined {
  if (contents.startsWith("@")) {
    return { id: contents.slice(1), kind: "user" };
  }
  if (contents.startsWith("#")) {
    const [id = "", fallback] = contents.slice(1).split("|", 2);
    return { id, kind: "channel", ...(fallback === undefined ? {} : { fallback }) };
  }
  if (contents.startsWith("!subteam^")) {
    const [id = "", fallback] = contents.slice(9).split("|", 2);
    return { id, kind: "usergroup", ...(fallback === undefined ? {} : { fallback }) };
  }
  if (contents.startsWith("!date^")) {
    const [descriptor = "", fallback] = contents.slice(6).split("|", 2);
    const [timestamp = "", format = ""] = descriptor.split("^", 3);
    return {
      id: timestamp,
      kind: "date",
      format,
      ...(fallback === undefined ? {} : { fallback }),
    };
  }
  if (contents === "!here" || contents === "!channel" || contents === "!everyone") {
    return { kind: "broadcast", range: contents.slice(1) };
  }
  const separator = contents.indexOf("|");
  if (separator >= 0) {
    return {
      href: contents.slice(0, separator),
      kind: "link",
      label: contents.slice(separator + 1),
    };
  }
  if (/^(?:https?:|mailto:)/.test(contents)) {
    return { href: contents, kind: "link", label: contents };
  }
  return undefined;
}

function nextControl(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    if (CONTROL_CHARACTERS.has(text[index] ?? "")) {
      return index;
    }
  }
  return text.length;
}

function tokenizeInline(text: string, depth: number): readonly MrkdwnToken[] {
  if (depth > 16) {
    return [{ kind: "text", value: decodeSlackEntities(text) }];
  }

  const tokens: MrkdwnToken[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    if (text.startsWith("```", cursor)) {
      const end = text.indexOf("```", cursor + 3);
      if (end >= 0) {
        tokens.push({ kind: "code_block", value: text.slice(cursor + 3, end) });
        cursor = end + 3;
        continue;
      }
    }

    const character = text[cursor] ?? "";
    if (character === "`") {
      const end = text.indexOf("`", cursor + 1);
      if (end > cursor + 1) {
        tokens.push({ kind: "code", value: text.slice(cursor + 1, end) });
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
      const end = text.indexOf(">", cursor + 1);
      if (end >= 0) {
        const token = specialToken(text.slice(cursor + 1, end));
        if (token !== undefined) {
          tokens.push(token);
          cursor = end + 1;
          continue;
        }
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

function safeHref(href: string): string | undefined {
  return /^(?:https?:|mailto:)/.test(href) ? href : undefined;
}

function fallbackDate(timestamp: string, fallback: string | undefined): ReactNode {
  if (fallback !== undefined) {
    return fallback;
  }
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) {
    return timestamp;
  }
  const date = new Date(seconds * 1000);
  return Number.isNaN(date.getTime()) ? timestamp : date.toISOString().slice(0, 10);
}

interface TokenViewProps {
  readonly token: MrkdwnToken;
}

function TokenView({ token }: TokenViewProps): ReactNode {
  const { resolvers } = useBlockKitContext();
  switch (token.kind) {
    case "text":
      return token.value;
    case "bold":
      return (
        <strong {...stylex.props(styles.bold)}>
          {token.children.map((child, index) => (
            <TokenView key={`${child.kind}-${String(index)}`} token={child} />
          ))}
        </strong>
      );
    case "italic":
      return (
        <em {...stylex.props(styles.italic)}>
          {token.children.map((child, index) => (
            <TokenView key={`${child.kind}-${String(index)}`} token={child} />
          ))}
        </em>
      );
    case "strike":
      return (
        <s {...stylex.props(styles.strike)}>
          {token.children.map((child, index) => (
            <TokenView key={`${child.kind}-${String(index)}`} token={child} />
          ))}
        </s>
      );
    case "code":
      return <code {...stylex.props(styles.inlineCode)}>{token.value}</code>;
    case "code_block":
      return <pre {...stylex.props(styles.pre)}>{token.value}</pre>;
    case "link": {
      const href = safeHref(token.href);
      return href === undefined ? (
        token.label
      ) : (
        <a {...stylex.props(styles.link)} href={href} rel="noreferrer">
          {token.label}
        </a>
      );
    }
    case "user":
      return (
        <span {...stylex.props(styles.mention)}>@{resolvers.user?.(token.id) ?? token.id}</span>
      );
    case "channel":
      return (
        <span {...stylex.props(styles.mention)}>
          #{resolvers.channel?.(token.id) ?? token.fallback ?? token.id}
        </span>
      );
    case "usergroup":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.usergroup?.(token.id) ?? token.fallback ?? token.id}
        </span>
      );
    case "team":
      return (
        <span {...stylex.props(styles.mention)}>@{resolvers.team?.(token.id) ?? token.id}</span>
      );
    case "broadcast":
      return <span {...stylex.props(styles.mention)}>@{token.range}</span>;
    case "date": {
      const seconds = Number(token.id);
      return (
        <>
          {Number.isFinite(seconds)
            ? (resolvers.date?.(seconds, token.format ?? "") ??
              fallbackDate(token.id, token.fallback))
            : fallbackDate(token.id, token.fallback)}
        </>
      );
    }
  }
  return assertNever(token);
}

export interface MrkdwnProps {
  readonly className?: string | undefined;
  readonly text: string;
}

export function Mrkdwn({ className, text }: MrkdwnProps): ReactElement {
  const sx = stylex.props(styles.text);
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      {tokenizeMrkdwn(text).map((token, index) => (
        <TokenView key={`${token.kind}-${String(index)}`} token={token} />
      ))}
    </div>
  );
}
