import * as stylex from "@stylexjs/stylex";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { useBlockKitContext } from "../context.js";
import { isSlackRichTextColor } from "../rich-text-color.js";
import { discriminator, fallbackLabel, isOptionalString, isRecord } from "../runtime.js";
import { safeHref, visibleLinkText } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import type {
  RichTextBlockData,
  RichTextBlockElementData,
  RichTextCitationElementData,
  RichTextInlineElementData,
  RichTextReferenceElementData,
} from "../types.js";
import {
  FileTextIcon,
  LinkIcon,
  ListRecordIcon,
  MessageSquareIcon,
  NotebookTextIcon,
  PackageIcon,
  WorkflowIcon,
} from "../icons.js";
import { CodePanel } from "./CodePanel.js";
import { formatSlackDate } from "./date.js";
import { useViewerClock } from "./use-viewer-clock.js";
import { coreEmojiGlyph, unicodeEmoji } from "./emoji.js";

const INLINE_ELEMENT_TYPES = {
  attachment_mention: true,
  broadcast: true,
  canvas: true,
  canvas_message_unfurl: true,
  canvas_user_mention: true,
  channel: true,
  citation: true,
  color: true,
  date: true,
  emoji: true,
  file: true,
  link: true,
  list_record: true,
  message_mention: true,
  salesforce_data_field: true,
  tag: true,
  team: true,
  text: true,
  user: true,
  usergroup: true,
  work_object_mention: true,
  workflow_mention: true,
} as const satisfies Readonly<Record<RichTextInlineElementData["type"], true>>;

const CONTAINER_ELEMENT_TYPES = {
  rich_text_list: true,
  rich_text_preformatted: true,
  rich_text_quote: true,
  rich_text_section: true,
} as const satisfies Readonly<Record<RichTextBlockElementData["type"], true>>;

const REFERENCE_LABEL_FIELDS = [
  "text",
  "url",
  "id",
  "user_id",
  "channel_id",
  "team_id",
  "file_id",
  "canvas_id",
  "record_id",
  "message_ts",
  "root_message_channel",
  "root_message_ts",
  "salesforce_record_id",
  "workflow_id",
] as const satisfies readonly (keyof RichTextReferenceElementData)[];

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

function hasOptionalFiniteNumberField(
  value: Readonly<Record<string, unknown>>,
  field: string,
): boolean {
  return value[field] === undefined || Number.isFinite(value[field]);
}

function hasValidReferenceLabels(value: Readonly<Record<string, unknown>>): boolean {
  for (const field of REFERENCE_LABEL_FIELDS) {
    if (!isOptionalString(value[field])) {
      return false;
    }
  }
  return true;
}

function isKnownInlineElement(value: unknown): value is RichTextInlineElementData {
  const type = discriminator(value);
  if (type === undefined || !Object.hasOwn(INLINE_ELEMENT_TYPES, type) || !isRecord(value)) {
    return false;
  }
  switch (type) {
    case "text":
      return typeof value["text"] === "string";
    case "link":
      return typeof value["url"] === "string" && isOptionalString(value["text"]);
    case "emoji":
      return typeof value["name"] === "string" && isOptionalString(value["unicode"]);
    case "user":
      return typeof value["user_id"] === "string";
    case "usergroup":
      return typeof value["usergroup_id"] === "string";
    case "channel":
      return typeof value["channel_id"] === "string";
    case "team":
      return typeof value["team_id"] === "string";
    case "broadcast":
      return typeof value["range"] === "string";
    case "date":
      return (
        Number.isFinite(value["timestamp"]) &&
        typeof value["format"] === "string" &&
        isOptionalString(value["fallback"]) &&
        isOptionalString(value["url"])
      );
    case "color":
      return isSlackRichTextColor(value["value"]);
    case "citation":
      // `details` is required by Slack but rendered defensively: a missing
      // or non-object value degrades to the bare index rather than throwing.
      return (
        hasOptionalFiniteNumberField(value, "index") &&
        isOptionalString(value["text"]) &&
        isOptionalString(value["url"])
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
      return hasValidReferenceLabels(value);
    default:
      return false;
  }
}

function isKnownContainerElement(value: unknown): value is RichTextBlockElementData {
  const type = discriminator(value);
  if (
    type === undefined ||
    !Object.hasOwn(CONTAINER_ELEMENT_TYPES, type) ||
    !isRecord(value) ||
    !Array.isArray(value["elements"])
  ) {
    return false;
  }
  switch (type) {
    case "rich_text_section":
      return true;
    case "rich_text_quote":
      return hasOptionalFiniteNumberField(value, "border");
    case "rich_text_preformatted":
      return hasOptionalFiniteNumberField(value, "border") && isOptionalString(value["language"]);
    case "rich_text_list":
      return (
        (value["style"] === "bullet" || value["style"] === "ordered") &&
        hasOptionalFiniteNumberField(value, "border") &&
        hasOptionalFiniteNumberField(value, "indent") &&
        hasOptionalFiniteNumberField(value, "offset") &&
        value["elements"].every(
          (section) =>
            isRecord(section) &&
            section["type"] === "rich_text_section" &&
            Array.isArray(section["elements"]),
        )
      );
    default:
      return false;
  }
}

function styledInline(content: ReactNode, richStyle: InlineStyle | undefined): ReactNode {
  let styled = content;
  if (richStyle?.bold === true) {
    styled = <strong {...stylex.props(styles.bold)}>{styled}</strong>;
  }
  if (richStyle?.italic === true) {
    styled = <em {...stylex.props(styles.italic)}>{styled}</em>;
  }
  if (richStyle?.strike === true) {
    styled = <s {...stylex.props(styles.strike)}>{styled}</s>;
  }
  if (richStyle?.underline === true) {
    styled = <span {...stylex.props(styles.underline)}>{styled}</span>;
  }
  if (richStyle?.code === true) {
    styled = <code {...stylex.props(styles.inlineCode)}>{styled}</code>;
  }
  return styled;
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

/** Glyph standing in for each entity kind's Slack icon (symbolic, not pixel-matched). */
const SLUG_ICONS: Readonly<
  Record<RichTextReferenceElementData["type"], (props: { size: number }) => ReactElement>
> = {
  attachment_mention: FileTextIcon,
  canvas: NotebookTextIcon,
  // Never drawn: the Builder prints nothing for a canvas_message_unfurl.
  canvas_message_unfurl: MessageSquareIcon,
  canvas_user_mention: NotebookTextIcon,
  file: FileTextIcon,
  list_record: ListRecordIcon,
  message_mention: MessageSquareIcon,
  // Never drawn: the Builder prints nothing for a salesforce_data_field.
  salesforce_data_field: PackageIcon,
  tag: PackageIcon,
  work_object_mention: PackageIcon,
  workflow_mention: WorkflowIcon,
};

interface ReferenceProps {
  readonly element: RichTextReferenceElementData;
}

/**
 * Entity slug: Slack's inline chip for canvases, list records, messages,
 * workflows, files and work objects — grey when the reference is only an id,
 * link-blue (and a link) when it carries a URL. The label is the payload's
 * text (Slack substitutes the resolved title, which the payload lacks).
 */
function EntitySlug({ element }: ReferenceProps): ReactElement {
  const href = element.url === undefined ? undefined : safeHref(element.url);
  const Icon = SLUG_ICONS[element.type];
  const appIcon = element.type === "work_object_mention";
  const body = (
    <>
      <span {...stylex.props(styles.slugIcon, appIcon && styles.slugAppIcon)} aria-hidden="true">
        <Icon size={appIcon ? 16 : 15} />
      </span>
      <span>{referenceLabel(element)}</span>
    </>
  );
  return href === undefined ? (
    <span {...stylex.props(styles.slug)} data-reference={element.type}>
      {body}
    </span>
  ) : (
    <a
      {...stylex.props(styles.slug, styles.slugLink)}
      data-reference={element.type}
      href={href}
      rel="noreferrer"
    >
      {body}
    </a>
  );
}

function detailString(
  details: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = details[key];
    if (typeof value === "string" && value !== "") {
      return value;
    }
  }
  return undefined;
}

interface CitationProps {
  readonly element: RichTextCitationElementData;
}

/**
 * Citation chip: bold index, a separator, the source's glyph (web sources)
 * and its display name, at 12px inside the line. Memory citations sit in the
 * 4px-padded box Slack gives their peek button.
 */
function Citation({ element }: CitationProps): ReactElement {
  const details: Readonly<Record<string, unknown>> = isRecord(element.details)
    ? element.details
    : {};
  const kind = detailString(details, ["citation_type"]);
  const label =
    detailString(details, ["display_name", "title", "app_name", "descriptor"]) ?? element.text;
  const href = element.url === undefined ? undefined : safeHref(element.url);
  const index = element.index === undefined ? undefined : String(element.index);
  let contents: ReactNode;
  if (label === undefined) {
    contents = <b {...stylex.props(styles.citationIndex)}>{index ?? "•"}</b>;
  } else if (kind === "memory") {
    contents = (
      <>
        <b {...stylex.props(styles.citationIndex)}>{index}</b>
        {`· ${label}`}
      </>
    );
  } else {
    contents = (
      <>
        <b {...stylex.props(styles.citationIndex)}>{index}</b>
        {"·"}
        <span {...stylex.props(styles.citationGlyph)} aria-hidden="true">
          {kind === "web" || kind === undefined ? (
            <LinkIcon size={12} />
          ) : kind === "message" ? (
            <MessageSquareIcon size={12} />
          ) : (
            <FileTextIcon size={12} />
          )}
        </span>
        {label}
      </>
    );
  }
  const inner = <span {...stylex.props(styles.citationContents)}>{contents}</span>;
  const chip =
    href === undefined ? (
      <span {...stylex.props(styles.citation)} data-citation={kind ?? "source"}>
        {inner}
      </span>
    ) : (
      <a
        {...stylex.props(styles.citation)}
        data-citation={kind ?? "source"}
        href={href}
        rel="noreferrer"
      >
        {inner}
      </a>
    );
  return kind === "memory" ? (
    <span {...stylex.props(styles.citationButton)}>
      <span {...stylex.props(styles.citationLink)}>{chip}</span>
    </span>
  ) : (
    <span {...stylex.props(styles.citationLink, styles.citationLinkInline)}>{chip}</span>
  );
}

interface InlineElementProps {
  readonly element: unknown;
}

function RichTextInlineFallback({ element }: InlineElementProps): ReactElement {
  return (
    <span
      {...stylex.props(styles.reference)}
      data-unhandled-rich-text-element={discriminator(element) ?? "unknown"}
    >
      {fallbackLabel(element, "rich text element")}
    </span>
  );
}

interface RichDateProps {
  readonly element: Extract<RichTextInlineElementData, { readonly type: "date" }>;
  readonly richStyle: InlineStyle | undefined;
}

/**
 * Slack's `c-mrkdwn__date`: the formatted date inline (a link when the
 * element carries a url), re-read in the viewer's zone once the client mounts.
 */
function RichDate({ element, richStyle }: RichDateProps): ReactElement {
  const { resolvers } = useBlockKitContext();
  const clock = useViewerClock();
  const content =
    resolvers.date?.(element.timestamp, element.format) ??
    formatSlackDate(element.timestamp, element.format, element.fallback, clock);
  const href = safeHref(element.url);
  return href === undefined ? (
    <span data-date suppressHydrationWarning>
      {styledInline(content, richStyle)}
    </span>
  ) : (
    <a
      {...stylex.props(styles.link)}
      data-date
      href={href}
      rel="noreferrer"
      suppressHydrationWarning
    >
      {styledInline(content, richStyle)}
    </a>
  );
}

function InlineElement({ element }: InlineElementProps): ReactNode {
  const { resolvers } = useBlockKitContext();
  if (!isKnownInlineElement(element)) {
    return <RichTextInlineFallback element={element} />;
  }
  const richStyle = inlineStyle(element);

  switch (element.type) {
    case "text":
      return styledInline(element.text, richStyle);
    case "link": {
      const href = safeHref(element.url);
      const label = visibleLinkText(element.text, element.url);
      return href === undefined ? (
        styledInline(label, richStyle)
      ) : (
        <a {...stylex.props(styles.link)} href={href} rel="noreferrer">
          {styledInline(label, richStyle)}
        </a>
      );
    }
    case "emoji":
      return (
        <span {...stylex.props(styles.emoji)} aria-label={`:${element.name}:`} role="img">
          {styledInline(
            resolvers.emoji?.(element.name, element.unicode) ??
              unicodeEmoji(element.unicode) ??
              coreEmojiGlyph(element.name) ??
              `:${element.name}:`,
            richStyle,
          )}
        </span>
      );
    case "user":
      return (
        <span {...stylex.props(styles.mention)} data-mention="user">
          {styledInline(<>@{resolvers.user?.(element.user_id) ?? element.user_id}</>, richStyle)}
        </span>
      );
    case "usergroup":
      return (
        <span {...stylex.props(styles.mention)} data-mention="usergroup">
          {styledInline(
            <>@{resolvers.usergroup?.(element.usergroup_id) ?? element.usergroup_id}</>,
            richStyle,
          )}
        </span>
      );
    case "channel":
      return (
        <span {...stylex.props(styles.mention)} data-mention="channel">
          {styledInline(
            <>#{resolvers.channel?.(element.channel_id) ?? element.channel_id}</>,
            richStyle,
          )}
        </span>
      );
    case "team": {
      // The Builder (measured 2026-09-06) prints nothing for a team mention it
      // cannot name; a host that resolves the team gets the mention chip.
      const teamName = resolvers.team?.(element.team_id);
      if (teamName === undefined) {
        return null;
      }
      return (
        <span {...stylex.props(styles.mention)} data-mention="team">
          {styledInline(<>@{teamName}</>, richStyle)}
        </span>
      );
    }
    case "broadcast":
      return (
        <span {...stylex.props(styles.broadcastMention)}>
          {styledInline(`@${element.range}`, richStyle)}
        </span>
      );
    case "date":
      return <RichDate element={element} richStyle={richStyle} />;
    case "color":
      return (
        <span>
          {styledInline(element.value, richStyle)}
          <span
            {...stylex.props(styles.colorSwatch)}
            aria-hidden="true"
            style={{ backgroundColor: element.value }}
          />
        </span>
      );
    case "citation":
      return <Citation element={element} />;
    case "attachment_mention": {
      // Slack renders attachment mentions as a bare link on the file name.
      const href = element.url === undefined ? undefined : safeHref(element.url);
      const label = element.text ?? element.url ?? referenceLabel(element);
      return href === undefined ? (
        <span data-reference={element.type}>{label}</span>
      ) : (
        <a
          {...stylex.props(styles.link)}
          data-reference={element.type}
          href={href}
          rel="noreferrer"
        >
          {label}
        </a>
      );
    }
    case "canvas_user_mention":
      return (
        <span {...stylex.props(styles.mention, styles.mentionMuted)} data-mention="canvas_user">
          @
          {element.user_id === undefined
            ? referenceLabel(element)
            : (resolvers.user?.(element.user_id) ?? element.user_id)}
        </span>
      );
    case "tag":
      return (
        <span {...stylex.props(styles.tag)} data-reference={element.type}>
          {referenceLabel(element)}
        </span>
      );
    case "canvas_message_unfurl":
    case "salesforce_data_field":
      // The Builder (measured 2026-09-06) accepts only ids here (root message
      // ts/channel, salesforce_record_id) and prints nothing for the element;
      // the client fetches what to show, the payload carries no text.
      return null;
    case "canvas":
    case "file":
    case "list_record":
    case "message_mention":
    case "work_object_mention":
    case "workflow_mention":
      return <EntitySlug element={element} />;
  }
  return assertNever(element);
}

interface RichContainerProps {
  /** 13px/19.07 context text (task details); sections drop the 22px body floor. */
  readonly compact?: boolean | undefined;
  readonly element: unknown;
  readonly path: string;
}

interface PreformattedInlineProps {
  readonly element: unknown;
}

/**
 * Preformatted children render as plain code text — Slack accepts the full
 * inline union inside rich_text_preformatted and shows mentions, emoji, and
 * dates as unstyled text (no links, chips, or highlights). Unknown runtime
 * shapes must still surface the visible fallback instead of silently
 * dropping content.
 */
function PreformattedInline({ element }: PreformattedInlineProps): ReactNode {
  const { resolvers } = useBlockKitContext();
  const clock = useViewerClock();
  if (isKnownInlineElement(element)) {
    switch (element.type) {
      case "text":
        return element.text;
      case "link":
        return visibleLinkText(element.text, element.url);
      case "user":
        return <>@{resolvers.user?.(element.user_id) ?? element.user_id}</>;
      case "usergroup":
        return <>@{resolvers.usergroup?.(element.usergroup_id) ?? element.usergroup_id}</>;
      case "channel":
        return <>#{resolvers.channel?.(element.channel_id) ?? element.channel_id}</>;
      case "team":
        return <>@{resolvers.team?.(element.team_id) ?? element.team_id}</>;
      case "broadcast":
        return `@${element.range}`;
      case "emoji":
        return `:${element.name}:`;
      case "date":
        return (
          resolvers.date?.(element.timestamp, element.format) ??
          formatSlackDate(element.timestamp, element.format, element.fallback, clock)
        );
      case "color":
        return element.value;
      case "citation":
        return `[${element.index ?? element.text ?? "source"}]`;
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
        return referenceLabel(element);
    }
    return assertNever(element);
  }
  return <RichTextInlineFallback element={element} />;
}

/** Ordered markers cycle decimal → alpha → roman by depth (applied to the list). */
function orderedMarkerStyle(indent: number): stylex.StyleXStyles {
  const variant = indent % 3;
  return variant === 1
    ? styles.listOrderedAlpha
    : variant === 2
      ? styles.listOrderedRoman
      : styles.listOrdered;
}

/** Bullet glyphs cycle disc → circle → square by depth (applied to each item). */
function bulletGlyphStyle(indent: number): stylex.StyleXStyles {
  const variant = indent % 3;
  return variant === 1
    ? styles.listBulletAlternate
    : variant === 2
      ? styles.listBulletSquare
      : styles.listBullet;
}

function RichContainer({ compact = false, element, path }: RichContainerProps): ReactElement {
  if (!isKnownContainerElement(element)) {
    return (
      <div
        {...stylex.props(styles.unhandled)}
        data-unhandled-rich-text-container={discriminator(element) ?? "unknown"}
      >
        {fallbackLabel(element, "rich text container")}
      </div>
    );
  }
  switch (element.type) {
    case "rich_text_section":
      return (
        <div
          {...stylex.props(styles.richSection, compact && styles.richSectionCompact)}
          data-rich-text-section
        >
          {element.elements.map((inline, index) => (
            <InlineElement
              key={`${discriminator(inline) ?? "unknown"}-${String(index)}`}
              element={inline}
            />
          ))}
        </div>
      );
    case "rich_text_quote":
      return (
        <blockquote
          {...stylex.props(styles.quote, element.border === 1 && styles.richBorder)}
          data-border={element.border ?? 0}
        >
          {element.elements.map((inline, index) => (
            <InlineElement
              key={`${discriminator(inline) ?? "unknown"}-${String(index)}`}
              element={inline}
            />
          ))}
        </blockquote>
      );
    case "rich_text_preformatted": {
      const code = element.elements.map((inline, index) => (
        <PreformattedInline
          element={inline}
          key={`${discriminator(inline) ?? "unknown"}-${String(index)}`}
        />
      ));
      // The Builder promotes language-tagged code to the captioned panel and
      // keeps the plain sunken pre otherwise.
      if (element.language !== undefined && element.language !== "") {
        return (
          <CodePanel bordered={element.border === 1} language={element.language}>
            {code}
          </CodePanel>
        );
      }
      return (
        <pre
          {...stylex.props(styles.pre, element.border === 1 && styles.richBorder)}
          data-border={element.border ?? 0}
        >
          {code}
        </pre>
      );
    }
    case "rich_text_list": {
      const rawIndent = Number.isFinite(element.indent) ? Math.trunc(element.indent ?? 0) : 0;
      const indent = Math.min(8, Math.max(0, rawIndent));
      const rawOffset = Number.isFinite(element.offset) ? Math.trunc(element.offset ?? 0) : 0;
      const start = Math.max(1, rawOffset + 1);
      // Slack nests one 28px step per indent level (measured).
      const listStyle: CSSProperties = {
        marginInlineStart: indent * 28,
      };
      const itemStyle =
        element.style === "ordered"
          ? styles.listItemOrdered
          : [styles.listItemBullet, bulletGlyphStyle(indent)];
      const items = element.elements.map((section, index) => (
        <li {...stylex.props(itemStyle)} key={`${path}.elements[${String(index)}]`}>
          {section.elements.map((inline, inlineIndex) => (
            <InlineElement
              key={`${discriminator(inline) ?? "unknown"}-${String(inlineIndex)}`}
              element={inline}
            />
          ))}
        </li>
      ));
      return element.style === "ordered" ? (
        <ol
          {...stylex.props(
            styles.list,
            orderedMarkerStyle(indent),
            element.border === 1 && styles.richBorder,
          )}
          data-border={element.border ?? 0}
          data-indent={indent}
          start={start}
          style={listStyle}
        >
          {items}
        </ol>
      ) : (
        <ul
          {...stylex.props(styles.list, element.border === 1 && styles.richBorder)}
          data-border={element.border ?? 0}
          data-indent={indent}
          style={listStyle}
        >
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
  /** Render as 13px/19.07 context text (Slack's task details). */
  readonly compact?: boolean | undefined;
  readonly path?: string | undefined;
}

export function RichText({
  block,
  className,
  compact = false,
  path = "block",
}: RichTextProps): ReactElement {
  const sx = stylex.props(styles.richText, compact && styles.richTextCompact);
  const value: unknown = block;
  const elements: unknown = isRecord(value) ? value["elements"] : undefined;
  return (
    <div {...sx} className={joinClassNames(sx.className, className)}>
      {Array.isArray(elements) ? (
        elements.map((element, index) => (
          <RichContainer
            compact={compact}
            key={`${discriminator(element) ?? "unknown"}-${String(index)}`}
            element={element}
            path={`${path}.elements[${String(index)}]`}
          />
        ))
      ) : (
        <div {...stylex.props(styles.unhandled)} data-unhandled-rich-text-block>
          {fallbackLabel(value, "rich text block")}
        </div>
      )}
    </div>
  );
}
