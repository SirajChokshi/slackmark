import * as stylex from "@stylexjs/stylex";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  RichTextBlockData,
  RichTextBlockElementData,
  RichTextInlineElementData,
  RichTextReferenceElementData,
} from "../types.js";
import { assertRichTextBlockData } from "../validation.js";

interface InlineStyle {
  readonly bold?: boolean | undefined;
  readonly code?: boolean | undefined;
  readonly italic?: boolean | undefined;
  readonly strike?: boolean | undefined;
  readonly underline?: boolean | undefined;
}

function inlineStyle(element: RichTextInlineElementData): InlineStyle | undefined {
  switch (element.type) {
    case "broadcast":
    case "channel":
    case "color":
    case "date":
    case "emoji":
    case "link":
    case "team":
    case "text":
    case "user":
    case "usergroup":
      return element.style;
    case "attachment_mention":
    case "canvas":
    case "canvas_message_unfurl":
    case "canvas_user_mention":
    case "citation":
    case "file":
    case "list_record":
    case "message_mention":
    case "salesforce_data_field":
    case "tag":
    case "work_object_mention":
    case "workflow_mention":
      return undefined;
  }
  return assertNever(element);
}

function safeHref(href: string): string | undefined {
  return /^(?:https?:|mailto:)/.test(href) ? href : undefined;
}

function fallbackDate(timestamp: number, fallback: string | undefined): string {
  if (fallback !== undefined) {
    return fallback;
  }
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? String(timestamp) : date.toISOString().slice(0, 10);
}

function unicodeEmoji(unicode: string | undefined): string | undefined {
  if (unicode === undefined) {
    return undefined;
  }
  const codePoints = unicode.split("-").map((part) => Number.parseInt(part, 16));
  if (codePoints.some((point) => !Number.isFinite(point))) {
    return undefined;
  }
  try {
    return String.fromCodePoint(...codePoints);
  } catch {
    return undefined;
  }
}

function referenceLabel(element: RichTextReferenceElementData): string {
  return (
    element.text ??
    element.id ??
    element.user_id ??
    element.channel_id ??
    element.team_id ??
    element.file_id ??
    element.canvas_id ??
    element.record_id ??
    element.message_ts ??
    element.workflow_id ??
    element.type
  );
}

interface InlineElementProps {
  readonly element: RichTextInlineElementData;
}

function InlineElement({ element }: InlineElementProps): ReactNode {
  const { resolvers } = useBlockKitContext();
  const richStyle = inlineStyle(element);
  const sx = stylex.props(
    richStyle?.bold === true && styles.bold,
    richStyle?.italic === true && styles.italic,
    richStyle?.strike === true && styles.strike,
    richStyle?.underline === true && styles.underline,
    richStyle?.code === true && styles.inlineCode,
  );

  switch (element.type) {
    case "text":
      return <span {...sx}>{element.text}</span>;
    case "link": {
      const href = safeHref(element.url);
      const label = element.text ?? element.url;
      return href === undefined ? (
        <span {...sx}>{label}</span>
      ) : (
        <a
          {...stylex.props(
            styles.link,
            richStyle?.bold === true && styles.bold,
            richStyle?.italic === true && styles.italic,
            richStyle?.strike === true && styles.strike,
            richStyle?.underline === true && styles.underline,
            richStyle?.code === true && styles.inlineCode,
          )}
          href={href}
          rel="noreferrer"
        >
          {label}
        </a>
      );
    }
    case "emoji":
      return (
        <span {...sx} aria-label={`:${element.name}:`} role="img">
          {resolvers.emoji?.(element.name, element.unicode) ??
            unicodeEmoji(element.unicode) ??
            `:${element.name}:`}
        </span>
      );
    case "user":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.user?.(element.user_id) ?? element.user_id}
        </span>
      );
    case "usergroup":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.usergroup?.(element.usergroup_id) ?? element.usergroup_id}
        </span>
      );
    case "channel":
      return (
        <span {...stylex.props(styles.mention)}>
          #{resolvers.channel?.(element.channel_id) ?? element.channel_id}
        </span>
      );
    case "team":
      return (
        <span {...stylex.props(styles.mention)}>
          @{resolvers.team?.(element.team_id) ?? element.team_id}
        </span>
      );
    case "broadcast":
      return <span {...stylex.props(styles.mention)}>@{element.range}</span>;
    case "date":
      return (
        <>
          {resolvers.date?.(element.timestamp, element.format) ??
            fallbackDate(element.timestamp, element.fallback)}
        </>
      );
    case "color":
      return (
        <span {...sx}>
          <span
            {...stylex.props(styles.colorSwatch)}
            aria-hidden="true"
            style={{ backgroundColor: element.value }}
          />
          {element.value}
        </span>
      );
    case "citation":
      return (
        <span {...stylex.props(styles.reference)}>
          [{element.index ?? element.text ?? "source"}]
        </span>
      );
    case "attachment_mention":
    case "canvas":
    case "canvas_message_unfurl":
    case "canvas_user_mention":
    case "file":
    case "list_record":
    case "message_mention":
    case "salesforce_data_field":
    case "tag":
    case "work_object_mention":
    case "workflow_mention":
      return <span {...stylex.props(styles.reference)}>{referenceLabel(element)}</span>;
  }
  return assertNever(element);
}

interface RichContainerProps {
  readonly element: RichTextBlockElementData;
  readonly path: string;
}

function RichContainer({ element, path }: RichContainerProps): ReactElement {
  switch (element.type) {
    case "rich_text_section":
      return (
        <div {...stylex.props(styles.richSection)} data-rich-text-section>
          {element.elements.map((inline, index) => (
            <InlineElement key={`${inline.type}-${String(index)}`} element={inline} />
          ))}
        </div>
      );
    case "rich_text_quote":
      return (
        <blockquote {...stylex.props(styles.quote)}>
          {element.elements.map((inline, index) => (
            <InlineElement key={`${inline.type}-${String(index)}`} element={inline} />
          ))}
        </blockquote>
      );
    case "rich_text_preformatted":
      return (
        <pre {...stylex.props(styles.pre)} data-language={element.language}>
          {element.elements.map((inline) =>
            inline.type === "text" ? inline.text : (inline.text ?? inline.url),
          )}
        </pre>
      );
    case "rich_text_list": {
      const listStyle: CSSProperties = {
        marginInlineStart: (element.indent ?? 0) * 20,
      };
      const items = element.elements.map((section, index) => (
        <li key={`${path}.elements[${String(index)}]`}>
          {section.elements.map((inline, inlineIndex) => (
            <InlineElement key={`${inline.type}-${String(inlineIndex)}`} element={inline} />
          ))}
        </li>
      ));
      return element.style === "ordered" ? (
        <ol {...stylex.props(styles.list)} start={(element.offset ?? 0) + 1} style={listStyle}>
          {items}
        </ol>
      ) : (
        <ul {...stylex.props(styles.list)} style={listStyle}>
          {items}
        </ul>
      );
    }
  }
  return assertNever(element);
}

export interface RichTextProps {
  readonly block: RichTextBlockData;
  readonly className?: string | undefined;
  readonly path?: string | undefined;
}

export function RichText({ block, className, path = "block" }: RichTextProps): ReactElement {
  assertRichTextBlockData(block, path);
  const sx = stylex.props(styles.richText);
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      {block.elements.map((element, index) => (
        <RichContainer
          key={`${element.type}-${String(index)}`}
          element={element}
          path={`${path}.elements[${String(index)}]`}
        />
      ))}
    </div>
  );
}
