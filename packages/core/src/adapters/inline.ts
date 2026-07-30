import type { Emphasis, Link, LinkReference, PhrasingContent, Strong, Text } from "mdast";
import { toString } from "mdast-util-to-string";

import type {
  ImageBlock,
  RichTextBlock,
  RichTextEmoji,
  RichTextInline,
  RichTextLink,
  RichTextStyle,
  RichTextText,
} from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import {
  ELLIPSIS,
  IMAGE_ALT_MAX_CHARS,
  IMAGE_URL_MAX_CHARS,
  SECTION_TEXT_MAX_CHARS,
} from "../constants.js";
import { sliceGraphemeSafe, sliceRequiredGraphemeSafe } from "../utf16.js";

const HTTP_URL_RE = /^(https?:|mailto:)/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif)(?:\?|#|$)/i;

export type HoistedImage = {
  readonly url: string;
  readonly alt: string;
  readonly title: string | undefined;
};

export interface InlineEmitResult {
  readonly elements: ReadonlyArray<RichTextInline>;
  readonly hoistedImages: ReadonlyArray<HoistedImage>;
}

/**
 * Convert mdast phrasing content into rich_text inline elements.
 */
export function emitPhrasing(
  nodes: ReadonlyArray<PhrasingContent>,
  ctx: ConversionContext,
  baseStyle: RichTextStyle = {},
): InlineEmitResult {
  const elements: RichTextInline[] = [];
  const hoistedImages: HoistedImage[] = [];
  const cursor = createPhrasingCursor(nodes);
  // remark splits <a href>label</a> into html/text/html siblings — track across nodes.
  let pendingAnchor: OpenAnchor | undefined;
  // remark also splits <b>bold</b> into html/text/html siblings, so formatting
  // tags must style the text nodes BETWEEN them; a per-call stack tracks the
  // currently open cross-node tags.
  const htmlStyles: RichTextStyle[] = [];
  const activeStyle = (): RichTextStyle => htmlStyles[htmlStyles.length - 1] ?? baseStyle;

  const flushPendingAnchor = (): void => {
    if (pendingAnchor === undefined) {
      return;
    }
    elements.push(anchorInline(pendingAnchor, ctx));
    pendingAnchor = undefined;
  };

  for (
    let item = nextPhrasingCursorItem(cursor, pendingAnchor === undefined);
    item !== undefined;
    item = nextPhrasingCursorItem(cursor, pendingAnchor === undefined)
  ) {
    if (item.kind === "slackLabeledLink") {
      if (item.parts.leadingText.length > 0) {
        elements.push(
          ...emitTextWithMentionsAndEmoji(
            { type: "text", value: item.parts.leadingText },
            activeStyle(),
            ctx,
          ),
        );
      }
      elements.push({
        type: "link",
        url: item.parts.url,
        text: item.parts.label,
        style: styleOrUndefined(activeStyle()),
      });
      continue;
    }
    const node = item.node;
    if (pendingAnchor !== undefined) {
      if (node.type === "html" && /^<\/a\s*>$/i.test(node.value.trim())) {
        flushPendingAnchor();
        continue;
      }
      if (node.type === "text") {
        pendingAnchor.textParts.push(node.value);
        continue;
      }
      if (node.type === "break") {
        pendingAnchor.textParts.push("\n");
        continue;
      }
      pendingAnchor.textParts.push(toString(node));
      continue;
    }

    if (node.type === "html") {
      const trimmed = node.value.trim();
      // remark parses <!here>, <!date^…>, <!subteam^…> as inline html — convert
      // them to their rich text elements instead of stripping (silent mangling).
      const entityInlines = slackEntityRichTextInlines(trimmed, activeStyle());
      if (entityInlines !== undefined) {
        elements.push(...entityInlines);
        continue;
      }
      const openOnly = /^<a\b([^>]{0,500})>\s*$/i.exec(trimmed);
      if (openOnly !== null) {
        const hrefMatch = /href\s*=\s*["']([^"']{0,3000})["']/i.exec(openOnly[1] ?? "");
        const href = hrefMatch?.[1];
        if (href !== undefined) {
          // Invalid hrefs still collect the label so the anchor text is not lost;
          // the flush degrades them to text with the URL as a suffix.
          pendingAnchor = {
            href,
            style: activeStyle(),
            textParts: [],
            valid: isValidLinkUrl(href),
          };
          continue;
        }
      }
      const openTag = HTML_STYLE_OPEN_RE.exec(trimmed);
      if (openTag !== null) {
        htmlStyles.push(htmlTagStyle(activeStyle(), openTag[1] ?? ""));
        continue;
      }
      if (HTML_STYLE_CLOSE_RE.test(trimmed)) {
        htmlStyles.pop();
        continue;
      }
      elements.push(...emitInlineHtml(node.value, activeStyle(), ctx));
      continue;
    }

    switch (node.type) {
      case "text": {
        elements.push(...emitTextWithMentionsAndEmoji(node as Text, activeStyle(), ctx));
        break;
      }
      case "strong": {
        const inner = emitPhrasing((node as Strong).children, ctx, {
          ...activeStyle(),
          bold: true,
        });
        elements.push(...inner.elements);
        hoistedImages.push(...inner.hoistedImages);
        break;
      }
      case "emphasis": {
        const inner = emitPhrasing((node as Emphasis).children, ctx, {
          ...activeStyle(),
          italic: true,
        });
        elements.push(...inner.elements);
        hoistedImages.push(...inner.hoistedImages);
        break;
      }
      case "delete": {
        const inner = emitPhrasing(node.children, ctx, { ...activeStyle(), strike: true });
        elements.push(...inner.elements);
        hoistedImages.push(...inner.hoistedImages);
        break;
      }
      case "inlineCode": {
        const el: RichTextText = {
          type: "text",
          text: node.value,
          style: styleOrUndefined({ ...activeStyle(), code: true }),
        };
        elements.push(el);
        break;
      }
      case "break": {
        elements.push({ type: "text", text: "\n", style: styleOrUndefined(activeStyle()) });
        break;
      }
      case "link": {
        elements.push(...emitLink(node, ctx, activeStyle()));
        break;
      }
      case "linkReference": {
        elements.push(...emitLinkReference(node, ctx, activeStyle()));
        break;
      }
      case "image": {
        const url = node.url;
        if (isPublicImageUrl(url)) {
          hoistedImages.push({
            url,
            alt: node.alt ?? "",
            title: node.title ?? undefined,
          });
          elements.push({
            type: "link",
            url,
            text: node.alt && node.alt.length > 0 ? node.alt : url,
            style: styleOrUndefined(activeStyle()),
          });
        } else {
          // Slack link elements require absolute http(s)/mailto URLs; anything
          // else (relative, ftp:, data:, empty) must degrade to text or the
          // whole message is rejected with invalid_blocks.
          const linkable = isValidLinkUrl(url);
          ctx.degradations.add({
            nodeType: "image",
            from: "image",
            to: linkable ? "link" : "text",
            reason: "Image URL is not a public http(s) png/jpg/gif ≤3000 chars",
            path: ctx.path,
          });
          const label = node.alt && node.alt.length > 0 ? node.alt : url.length > 0 ? url : "image";
          if (linkable) {
            elements.push({
              type: "link",
              url,
              text: label,
              style: styleOrUndefined(activeStyle()),
            });
          } else {
            const suffix = url.length > 0 && url !== label ? ` (${url})` : "";
            elements.push({
              type: "text",
              text: `${label}${suffix}`,
              style: styleOrUndefined(activeStyle()),
            });
          }
        }
        break;
      }
      case "imageReference": {
        const def = ctx.definitions.get(node.identifier.toLowerCase());
        if (def === undefined) {
          elements.push({
            type: "text",
            text: node.alt ?? node.identifier,
            style: styleOrUndefined(activeStyle()),
          });
          break;
        }
        const asImage = emitPhrasing(
          [
            {
              type: "image",
              url: def.url,
              alt: node.alt ?? undefined,
              title: def.title ?? undefined,
            },
          ],
          ctx,
          activeStyle(),
        );
        elements.push(...asImage.elements);
        hoistedImages.push(...asImage.hoistedImages);
        break;
      }
      case "footnoteReference": {
        const number = ctx.footnoteNumbers.get(node.identifier);
        elements.push({
          type: "text",
          text:
            number === undefined ? `[^${node.label ?? node.identifier}]` : `[${String(number)}]`,
          style: styleOrUndefined(activeStyle()),
        });
        break;
      }
      case "inlineMath": {
        elements.push({
          type: "text",
          text: node.value,
          style: styleOrUndefined({ ...activeStyle(), code: true }),
        });
        ctx.degradations.add({
          nodeType: "inlineMath",
          from: "inlineMath",
          to: "style.code",
          reason: "Math is emitted as preformatted/code text",
          path: ctx.path,
        });
        break;
      }
      default: {
        const text = toString(node);
        if (text.length > 0) {
          elements.push({ type: "text", text, style: styleOrUndefined(activeStyle()) });
        }
        break;
      }
    }
  }

  flushPendingAnchor();
  return { elements: coalesceText(elements), hoistedImages };
}

/**
 * Plain string from phrasing (strips styles) — for headers etc.
 */
export function phrasingToPlain(nodes: ReadonlyArray<PhrasingContent>): string {
  return toString({ type: "paragraph", children: nodes as PhrasingContent[] });
}

export function isPublicImageUrl(url: string): boolean {
  if (url.length === 0 || url.length > IMAGE_URL_MAX_CHARS) {
    return false;
  }
  if (!HTTP_URL_RE.test(url)) {
    return false;
  }
  if (
    /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      url,
    )
  ) {
    return false;
  }
  return IMAGE_EXT_RE.test(url);
}

/**
 * Count images that {@link emitPhrasing} would hoist into separate image blocks.
 */
export function countHoistableImages(
  nodes: ReadonlyArray<PhrasingContent>,
  ctx: ConversionContext,
): number {
  let count = 0;
  for (const node of nodes) {
    switch (node.type) {
      case "image": {
        if (isPublicImageUrl(node.url)) {
          count += 1;
        }
        break;
      }
      case "imageReference": {
        const def = ctx.definitions.get(node.identifier.toLowerCase());
        if (def !== undefined && isPublicImageUrl(def.url)) {
          count += 1;
        }
        break;
      }
      case "strong":
      case "emphasis":
      case "delete": {
        count += countHoistableImages(node.children, ctx);
        break;
      }
      case "text":
      case "inlineCode":
      case "break":
      case "link":
      case "linkReference":
      case "footnoteReference":
      case "html":
      case "inlineMath":
        break;
      default: {
        // Other phrasing (e.g. extensions) cannot hoist images.
        break;
      }
    }
  }
  return count;
}

/**
 * Record images a link label swallows. Slack link elements carry plain text, and hoisting
 * would detach the image from its link, so only the alt text survives.
 */
function flagImagesLostInLabel(
  nodes: ReadonlyArray<PhrasingContent>,
  ctx: ConversionContext,
): void {
  for (const node of nodes) {
    switch (node.type) {
      case "image": {
        addImageLostInLabel(node.url, ctx);
        break;
      }
      case "imageReference": {
        const def = ctx.definitions.get(node.identifier.toLowerCase());
        addImageLostInLabel(def?.url ?? node.identifier, ctx);
        break;
      }
      case "strong":
      case "emphasis":
      case "delete": {
        flagImagesLostInLabel(node.children, ctx);
        break;
      }
      case "text":
      case "inlineCode":
      case "break":
      case "link":
      case "linkReference":
      case "footnoteReference":
      case "html":
      case "inlineMath":
        break;
      default: {
        // Other phrasing (e.g. extensions) cannot carry images.
        break;
      }
    }
  }
}

function addImageLostInLabel(url: string, ctx: ConversionContext): void {
  ctx.degradations.add({
    nodeType: "image",
    from: "image",
    to: "text",
    reason: `Image nested in a link is dropped; only its alt text survives (${url})`,
    path: ctx.path,
  });
}

export function truncateLabel(label: string, max: number): { text: string; truncated: boolean } {
  if (label.length <= max) {
    return { text: label, truncated: false };
  }
  if (max <= 0) {
    return { text: "", truncated: true };
  }
  return { text: `${sliceGraphemeSafe(label, Math.max(0, max - 1))}${ELLIPSIS}`, truncated: true };
}

/** Standalone image block for an image hoisted out of phrasing content. */
export function hoistedImageBlock(h: HoistedImage, ctx: ConversionContext): ImageBlock {
  return {
    type: "image",
    image_url: h.url,
    alt_text: clampImageText(h.alt.length > 0 ? h.alt : "image", ctx, "alt_text"),
    title:
      h.title !== undefined && h.title.length > 0
        ? { type: "plain_text", text: clampImageText(h.title, ctx, "title") }
        : undefined,
  };
}

/** Clamp section mrkdwn to 3000 chars and record a degradation when clipped. */
export function clampSectionText(text: string, ctx: ConversionContext, nodeType: string): string {
  if (text.length <= SECTION_TEXT_MAX_CHARS) {
    return text;
  }
  const truncated = sliceRequiredGraphemeSafe(text, SECTION_TEXT_MAX_CHARS);
  ctx.degradations.add({
    nodeType,
    from: `${String(text.length)} chars`,
    to: `${String(truncated.length)} chars`,
    reason: "Section text truncated to 3000-char limit",
    path: ctx.path,
  });
  return truncated;
}

/** rich_text_preformatted block shared by code/math/mermaid/table fallbacks. */
export function preformattedRichText(text: string, language: string | undefined): RichTextBlock {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_preformatted",
        elements: [{ type: "text", text: text.length > 0 ? text : " " }],
        border: 0,
        language,
      },
    ],
  };
}

/** Apply Slack's preformatted-language capability and record an omitted language. */
export function capabilityAwarePreformattedRichText(
  text: string,
  language: string | undefined,
  nodeType: string,
  ctx: ConversionContext,
): RichTextBlock {
  const withLanguage = ctx.config.capabilities.preformattedLanguage;
  if (language !== undefined && !withLanguage) {
    ctx.degradations.add({
      nodeType,
      from: "preformatted.language",
      to: "preformatted",
      reason: "preformattedLanguage capability unavailable; omitting language",
      path: ctx.path,
    });
  }
  return preformattedRichText(text, withLanguage ? language : undefined);
}

/** Clamp image alt/title to Slack limits and record a degradation when clipped. */
export function clampImageText(
  value: string,
  ctx: ConversionContext,
  field: "alt_text" | "title",
): string {
  if (value.length <= IMAGE_ALT_MAX_CHARS) {
    return value;
  }
  ctx.degradations.add({
    nodeType: "image",
    from: field,
    to: "truncated",
    reason: `Image ${field} truncated to ${String(IMAGE_ALT_MAX_CHARS)} chars`,
    path: ctx.path,
  });
  return sliceRequiredGraphemeSafe(value, IMAGE_ALT_MAX_CHARS);
}

function styleOrUndefined(style: RichTextStyle): RichTextStyle | undefined {
  if (
    style.bold === true ||
    style.italic === true ||
    style.strike === true ||
    style.code === true ||
    style.underline === true
  ) {
    return style;
  }
  return undefined;
}

// Raw Slack mrkdwn entity tokens (<@U…>, <#C…>, <!here>, <!subteam^S…>, <!date^…>).
// These carry Slack IDs directly, so they convert unconditionally — no resolvers needed.
// Sticky + ignoreCase (`iy`) candidate form for the single-pass scanner; strict parse follows.
const SLACK_ENTITY_AT_RE =
  /<([@#!][^<>]{1,340}|(?:https?:|mailto:)[^<>|]{1,3000}(?:\|[^<>]{1,300})?)>/iy;
// charCodeAt gates so sticky regexes only run at plausible token starts.
const CHAR_LT = 60; // <
const CHAR_GT = 62; // >
const CHAR_HASH = 35; // #
const CHAR_AT = 64; // @
const CHAR_COLON = 58; // :
const SLACK_USER_RE = /^@([UW][A-Z0-9]{1,60})(?:\|[^>]{0,300})?$/;
const SLACK_CHANNEL_RE = /^#([CDG][A-Z0-9]{1,60})(?:\|[^>]{0,300})?$/;
const SLACK_USERGROUP_RE = /^!subteam\^(S[A-Z0-9]{1,60})(?:\|[^>]{0,300})?$/;
const SLACK_BROADCAST_RE = /^!(here|channel|everyone)(?:\|[^>]{0,300})?$/;
const SLACK_DATE_RE =
  /^!date\^(\d{1,13})\^([^^|]{1,300})(?:\^([^^|]{1,3000}))?(?:\|([^]{0,300}))?$/;
const SLACK_LINK_URL_RE = /^(?:https?:|mailto:)[^\s<>|]+$/i;
const WHITESPACE_CHARACTER_RE = /\s/u;

// Require a non-identifier boundary so emails like user@example.com are not
// mentions. Handles may contain dots ("john.doe") but never start or end with
// one — a trailing dot is sentence punctuation ("ping @sarah."), and matching
// it made the handle unresolvable. Shared source keeps the probe and scanner aligned.
const MENTION_PATTERN = String.raw`(?<![A-Za-z0-9._-])@([a-zA-Z0-9_-](?:[a-zA-Z0-9._-]{0,62}[a-zA-Z0-9_-])?)|(?<![A-Za-z0-9_-])#([a-zA-Z0-9_-]{1,80})`;
const MENTION_RE = new RegExp(MENTION_PATTERN, "g");
const MENTION_AT_RE = new RegExp(MENTION_PATTERN, "y");

// Every well-formed `:name:` becomes an emoji element — Slack accepts arbitrary
// names and renders a literal `:name:` fallback for unknown ones (verified via
// Builder probe 2026-07-22), which is also the only way custom workspace emoji
// (`:party-parrot:`) can work. Word boundaries prevent misparsing times/ratios
// like `12:30:45` (same rule as react-blockkit's mrkdwn tokenizer).
const EMOJI_AT_RE = /(?<![A-Za-z0-9]):([a-z0-9_+-]{1,64}):(?![A-Za-z0-9])/y;

/** Parse the inside of one `<…>` token into a rich text element, or undefined if not Slack syntax. */
function slackEntityElement(inner: string, style: RichTextStyle): RichTextInline | undefined {
  const labeledLink = parseSlackLabeledLink(inner, false);
  if (labeledLink !== undefined) {
    return {
      type: "link",
      url: labeledLink.url,
      text: labeledLink.label,
      style: styleOrUndefined(style),
    };
  }
  if (isValidLinkUrl(inner) && SLACK_LINK_URL_RE.test(inner)) {
    return {
      type: "link",
      url: inner,
      text: inner,
      style: styleOrUndefined(style),
    };
  }
  const user = SLACK_USER_RE.exec(inner);
  if (user?.[1] !== undefined) {
    return { type: "user", user_id: user[1], style: styleOrUndefined(style) };
  }
  const channel = SLACK_CHANNEL_RE.exec(inner);
  if (channel?.[1] !== undefined) {
    return { type: "channel", channel_id: channel[1], style: styleOrUndefined(style) };
  }
  const usergroup = SLACK_USERGROUP_RE.exec(inner);
  if (usergroup?.[1] !== undefined) {
    return { type: "usergroup", usergroup_id: usergroup[1], style: styleOrUndefined(style) };
  }
  const broadcast = SLACK_BROADCAST_RE.exec(inner);
  if (broadcast !== null) {
    const range = broadcast[1];
    if (range === "here" || range === "channel" || range === "everyone") {
      return { type: "broadcast", range, style: styleOrUndefined(style) };
    }
  }
  const date = SLACK_DATE_RE.exec(inner);
  if (date?.[1] !== undefined && date[2] !== undefined) {
    const timestamp = Number(date[1]);
    if (Number.isSafeInteger(timestamp)) {
      return {
        type: "date",
        timestamp,
        format: date[2],
        url: date[3],
        fallback: date[4],
        style: styleOrUndefined(style),
      };
    }
  }
  return undefined;
}

interface ParsedSlackLabeledLink {
  readonly url: string;
  readonly label: string;
}

function parseSlackLabeledLink(
  inner: string,
  allowMarkdownPunctuation: boolean,
): ParsedSlackLabeledLink | undefined {
  const pipeIndex = inner.indexOf("|");
  if (pipeIndex <= 0) {
    return undefined;
  }
  const url = inner.slice(0, pipeIndex);
  const label = inner.slice(pipeIndex + 1);
  if (
    !isValidLinkUrl(url) ||
    !SLACK_LINK_URL_RE.test(url) ||
    !isValidSlackLinkLabel(label) ||
    (!allowMarkdownPunctuation && hasMarkdownFormattingPunctuation(label))
  ) {
    return undefined;
  }
  return { url, label };
}

function isValidSlackLinkLabel(label: string): boolean {
  if (label.length === 0 || label.length > 300 || label.startsWith(" ") || label.endsWith(" ")) {
    return false;
  }
  for (const character of label) {
    if (
      character === "<" ||
      character === ">" ||
      character === "|" ||
      (character !== " " && WHITESPACE_CHARACTER_RE.test(character))
    ) {
      return false;
    }
  }
  return true;
}

function hasMarkdownFormattingPunctuation(label: string): boolean {
  return (
    label.includes("*") ||
    label.includes("_") ||
    label.includes("~") ||
    label.includes("`") ||
    label.includes("[") ||
    label.includes("]")
  );
}

/**
 * Single-pass text-run tokenizer. Walks once against an ordered token table
 * (entity → mention → emoji), preserving the historical three-pass priority.
 * Mentions only attempt when a resolver is configured. `sawEntity` lets HTML
 * callers keep their non-entity path when nothing parsed.
 */
function scanTextRun(
  value: string,
  style: RichTextStyle,
  resolveUser?: (handle: string) => string | undefined,
  resolveChannel?: (name: string) => string | undefined,
): { elements: RichTextInline[]; sawEntity: boolean } {
  const scanMentions = resolveUser !== undefined || resolveChannel !== undefined;
  const styleOpt = styleOrUndefined(style);
  const out: RichTextInline[] = [];
  let sawEntity = false;
  let i = 0;
  let textStart = 0;

  while (i < value.length) {
    const ch = value.charCodeAt(i);
    let element: RichTextInline | undefined;
    let tokenEnd = 0;

    // Token table (priority order): entity → mention → emoji.
    if (ch === CHAR_LT && value.charCodeAt(i - 1) !== CHAR_LT) {
      SLACK_ENTITY_AT_RE.lastIndex = i;
      const match = SLACK_ENTITY_AT_RE.exec(value);
      if (match !== null && value.charCodeAt(SLACK_ENTITY_AT_RE.lastIndex) !== CHAR_GT) {
        // Failed strict parse: leave the candidate for later mention/emoji/text.
        element = slackEntityElement(match[1] ?? "", style);
        if (element !== undefined) {
          tokenEnd = SLACK_ENTITY_AT_RE.lastIndex;
          sawEntity = true;
        }
      }
    } else if (scanMentions && (ch === CHAR_AT || ch === CHAR_HASH)) {
      MENTION_AT_RE.lastIndex = i;
      const match = MENTION_AT_RE.exec(value);
      if (match !== null) {
        const userHandle = match[1];
        const channelName = match[2];
        if (userHandle !== undefined && resolveUser !== undefined) {
          const userId = resolveUser(userHandle);
          if (userId !== undefined && userId.length > 0) {
            element = { type: "user", user_id: userId, style: styleOpt };
            tokenEnd = MENTION_AT_RE.lastIndex;
          }
        } else if (channelName !== undefined && resolveChannel !== undefined) {
          const channelId = resolveChannel(channelName);
          if (channelId !== undefined && channelId.length > 0) {
            element = { type: "channel", channel_id: channelId, style: styleOpt };
            tokenEnd = MENTION_AT_RE.lastIndex;
          }
        }
        // Unresolved / wrong-kind: leave for emoji/text (mention charset has no ':').
      }
    } else if (ch === CHAR_COLON) {
      EMOJI_AT_RE.lastIndex = i;
      const match = EMOJI_AT_RE.exec(value);
      if (match !== null) {
        const emoji: RichTextEmoji = { type: "emoji", name: match[1] ?? "" };
        element = emoji;
        tokenEnd = EMOJI_AT_RE.lastIndex;
      }
    }

    if (element !== undefined) {
      if (i > textStart) {
        out.push({ type: "text", text: value.slice(textStart, i), style: styleOpt });
      }
      out.push(element);
      i = tokenEnd;
      textStart = i;
      continue;
    }
    i += 1;
  }

  if (textStart < value.length) {
    out.push({ type: "text", text: value.slice(textStart), style: styleOpt });
  }
  if (out.length === 0) {
    out.push({ type: "text", text: value, style: styleOpt });
  }
  return { elements: out, sawEntity };
}

/**
 * Section inlines for raw HTML values carrying Slack entity tokens (remark parses
 * `<!here>` and friends as html nodes). Undefined when the value has no entities.
 */
export function slackEntityRichTextInlines(
  value: string,
  style: RichTextStyle,
): ReadonlyArray<RichTextInline> | undefined {
  // Mentions stay off — HTML entity nodes historically only split entities + emoji.
  const { elements, sawEntity } = scanTextRun(value, style);
  return sawEntity ? elements : undefined;
}

/** True when mention resolvers are configured and phrasing contains @user / #channel tokens. */
export function phrasingNeedsMentionResolution(
  nodes: ReadonlyArray<PhrasingContent>,
  ctx: ConversionContext,
): boolean {
  const resolvers = ctx.config.mentionResolvers;
  if (resolvers?.resolveUser === undefined && resolvers?.resolveChannel === undefined) {
    return false;
  }
  const plain = phrasingToPlain(nodes);
  MENTION_RE.lastIndex = 0;
  return MENTION_RE.test(plain);
}

function emitTextWithMentionsAndEmoji(
  node: Text,
  style: RichTextStyle,
  ctx: ConversionContext,
): RichTextInline[] {
  const resolvers = ctx.config.mentionResolvers;
  return scanTextRun(node.value, style, resolvers?.resolveUser, resolvers?.resolveChannel).elements;
}

interface SlackLabeledLinkParts {
  readonly leadingText: string;
  readonly url: string;
  readonly label: string;
  readonly trailingText: string;
}

export interface PhrasingCursor {
  readonly nodes: ReadonlyArray<PhrasingContent>;
  index: number;
  remainder: Text | undefined;
}

export type PhrasingCursorItem =
  | { readonly kind: "node"; readonly node: PhrasingContent }
  | { readonly kind: "slackLabeledLink"; readonly parts: SlackLabeledLinkParts };

export function createPhrasingCursor(nodes: ReadonlyArray<PhrasingContent>): PhrasingCursor {
  return { nodes, index: 0, remainder: undefined };
}

/**
 * Advance through phrasing once while repairing only canonical GFM fractures.
 * A tail remnant is revisited before the following AST node, so adjacent Slack
 * entities are recognized without recursion or destructive array rewrites.
 */
export function nextPhrasingCursorItem(
  cursor: PhrasingCursor,
  repairSlackLinks = true,
): PhrasingCursorItem | undefined {
  const fromRemainder = cursor.remainder !== undefined;
  const node = cursor.remainder ?? cursor.nodes[cursor.index];
  if (node === undefined) {
    return undefined;
  }

  if (repairSlackLinks) {
    const compact = compactSlackLabeledLink(node);
    if (compact !== undefined) {
      cursor.remainder = undefined;
      if (!fromRemainder) {
        cursor.index += 1;
      }
      return { kind: "slackLabeledLink", parts: compact };
    }

    const linkIndex = cursor.index + (fromRemainder ? 0 : 1);
    const tailIndex = linkIndex + 1;
    const parts = slackLabeledLinkParts(node, cursor.nodes[linkIndex], cursor.nodes[tailIndex]);
    if (parts !== undefined) {
      const tail = cursor.nodes[tailIndex];
      cursor.index = tailIndex + 1;
      cursor.remainder =
        parts.trailingText.length > 0 && tail?.type === "text"
          ? { ...tail, value: parts.trailingText }
          : undefined;
      return { kind: "slackLabeledLink", parts };
    }
  }

  cursor.remainder = undefined;
  if (!fromRemainder) {
    cursor.index += 1;
  }
  return { kind: "node", node };
}

/**
 * Recognize only GFM's three-node fracture of one lexical Slack link. This
 * repairs a parser artifact without allowing entity recognition to cross
 * formatting or arbitrary mdast boundaries.
 */
function slackLabeledLinkParts(
  lead: PhrasingContent,
  linkNode: PhrasingContent | undefined,
  tail: PhrasingContent | undefined,
): SlackLabeledLinkParts | undefined {
  if (lead.type !== "text" || !lead.value.endsWith("<")) {
    return undefined;
  }
  if (linkNode?.type !== "link" || tail?.type !== "text") {
    return undefined;
  }
  if (
    !areSourceAdjacent(lead, linkNode) ||
    !areSourceAdjacent(linkNode, tail) ||
    !isCanonicalGfmAutolink(linkNode, false)
  ) {
    return undefined;
  }
  const url = linkNode.url;
  const pipeIndex = url.indexOf("|");
  const firstLabelWord = url.slice(pipeIndex + 1);
  if (pipeIndex <= 0 || firstLabelWord.length === 0) {
    return undefined;
  }
  const closeIndex = tail.value.indexOf(">");
  const labelRemainder = tail.value.slice(0, closeIndex);
  if (closeIndex === -1 || !labelRemainder.startsWith(" ")) {
    return undefined;
  }
  const parsed = parseSlackLabeledLink(`${url}${labelRemainder}`, true);
  if (parsed === undefined) {
    return undefined;
  }
  return {
    leadingText: lead.value.slice(0, -1),
    url: parsed.url,
    label: parsed.label,
    trailingText: tail.value.slice(closeIndex + 1),
  };
}

function compactSlackLabeledLink(node: PhrasingContent): SlackLabeledLinkParts | undefined {
  if (node.type !== "link" || !isCanonicalGfmAutolink(node, true)) {
    return undefined;
  }
  const parsed = parseSlackLabeledLink(node.url, true);
  if (parsed === undefined) {
    return undefined;
  }
  return {
    leadingText: "",
    url: parsed.url,
    label: parsed.label,
    trailingText: "",
  };
}

function isCanonicalGfmAutolink(node: Link, enclosed: boolean): boolean {
  const child = node.children[0];
  if (
    node.children.length !== 1 ||
    child?.type !== "text" ||
    child.value !== node.url ||
    (node.title !== null && node.title !== undefined)
  ) {
    return false;
  }
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  const childStart = child.position?.start.offset;
  const childEnd = child.position?.end.offset;
  if (
    start === undefined ||
    end === undefined ||
    childStart === undefined ||
    childEnd === undefined
  ) {
    return false;
  }
  const enclosureChars = enclosed ? 2 : 0;
  return (
    end - start === node.url.length + enclosureChars &&
    childEnd - childStart === node.url.length &&
    childStart === start + (enclosed ? 1 : 0) &&
    childEnd === end - (enclosed ? 1 : 0)
  );
}

function areSourceAdjacent(left: PhrasingContent, right: PhrasingContent): boolean {
  const leftEnd = left.position?.end.offset;
  const rightStart = right.position?.start.offset;
  return leftEnd !== undefined && rightStart !== undefined && leftEnd === rightStart;
}

function emitLink(node: Link, ctx: ConversionContext, style: RichTextStyle): RichTextInline[] {
  const url = node.url;
  const text = phrasingToPlain(node.children);
  flagImagesLostInLabel(node.children, ctx);
  if (url.includes("|") && isCanonicalGfmAutolink(node, false)) {
    return [{ type: "text", text, style: styleOrUndefined(style) }];
  }
  if (!isValidLinkUrl(url)) {
    ctx.degradations.add({
      nodeType: "link",
      from: "link",
      to: "text",
      reason: "Invalid or oversized URL",
      path: ctx.path,
    });
    const suffix = url.length > 0 && url !== text ? ` (${url})` : "";
    return [{ type: "text", text: `${text}${suffix}`, style: styleOrUndefined(style) }];
  }
  const link: RichTextLink = {
    type: "link",
    url,
    text: text.length > 0 ? text : url,
    style: styleOrUndefined(style),
  };
  return [link];
}

function emitLinkReference(
  node: LinkReference,
  ctx: ConversionContext,
  style: RichTextStyle,
): RichTextInline[] {
  const def = ctx.definitions.get(node.identifier.toLowerCase());
  if (def === undefined) {
    flagImagesLostInLabel(node.children, ctx);
    return [
      {
        type: "text",
        text: phrasingToPlain(node.children) || node.identifier,
        style: styleOrUndefined(style),
      },
    ];
  }
  return emitLink(
    {
      type: "link",
      url: def.url,
      title: def.title ?? undefined,
      children: node.children,
    },
    ctx,
    style,
  );
}

/**
 * Slack rich text link elements require absolute http(s)/mailto URLs; relative
 * URLs (`/path`, `#fragment`) or other schemes are rejected with invalid_blocks.
 * https://docs.slack.dev/reference/block-kit/block-elements/rich-text-elements
 */
export function isValidLinkUrl(url: string): boolean {
  if (url.length === 0 || url.length > IMAGE_URL_MAX_CHARS) {
    return false;
  }
  return HTTP_URL_RE.test(url);
}

/** Anchor state collected across `<a href>` … `</a>` tags before emission. */
interface OpenAnchor {
  readonly href: string;
  readonly style: RichTextStyle;
  readonly textParts: string[];
  readonly valid: boolean;
}

/** Emit a collected anchor as a link, or degrade to text+suffix when the href is not link-safe. */
function anchorInline(anchor: OpenAnchor, ctx: ConversionContext): RichTextInline {
  const label = anchor.textParts.join("");
  if (anchor.valid) {
    return {
      type: "link",
      url: anchor.href,
      text: label.length > 0 ? label : anchor.href,
      style: styleOrUndefined(anchor.style),
    };
  }
  ctx.degradations.add({
    nodeType: "link",
    from: "link",
    to: "text",
    reason: "Invalid or oversized URL",
    path: ctx.path,
  });
  const base = label.length > 0 ? label : anchor.href;
  const suffix =
    label.length > 0 && anchor.href.length > 0 && anchor.href !== label ? ` (${anchor.href})` : "";
  return { type: "text", text: `${base}${suffix}`, style: styleOrUndefined(anchor.style) };
}

// remark emits formatting tags as standalone html nodes (<b> and </b> are
// siblings of the text they wrap); these single-tag patterns drive the
// cross-node style stack in emitPhrasing.
const HTML_STYLE_OPEN_RE = /^<(b|strong|i|em|s|del|code)(\s+[^>]{0,200})?>$/i;
const HTML_STYLE_CLOSE_RE = /^<\/(b|strong|i|em|s|del|code)\s*>$/i;

function htmlTagStyle(base: RichTextStyle, tag: string): RichTextStyle {
  const t = tag.toLowerCase();
  if (t === "b" || t === "strong") {
    return { ...base, bold: true };
  }
  if (t === "i" || t === "em") {
    return { ...base, italic: true };
  }
  if (t === "s" || t === "del") {
    return { ...base, strike: true };
  }
  return { ...base, code: true };
}

// Alternatives in match order: known tag (optionally self-closing), unknown
// tag (stripped), a text run, or a stray "<" kept literal so unknown tags can
// never leak fragments like "ad>" into the output.
const INLINE_TAG_RE =
  /<\/?(b|strong|i|em|s|del|code|br|a)(\s+[^>]{0,200})?\s*\/?>|<[^>]{0,200}>|[^<]+|</gi;

function emitInlineHtml(
  html: string,
  style: RichTextStyle,
  ctx: ConversionContext,
): RichTextInline[] {
  const out: RichTextInline[] = [];
  const stack: Array<{ tag: string; style: RichTextStyle }> = [];
  let current = style;
  let openAnchor: OpenAnchor | undefined;
  INLINE_TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null = INLINE_TAG_RE.exec(html);
  let strippedUnknown = false;
  while (m !== null) {
    const token = m[0];
    if (token.startsWith("<") && token.length > 1 && m[1] === undefined) {
      // Unknown <…> tag — strip it (flagged below) instead of leaking fragments.
      strippedUnknown = true;
      m = INLINE_TAG_RE.exec(html);
      continue;
    }
    if (token.startsWith("<") && m[1] !== undefined) {
      const tag = (m[1] ?? "").toLowerCase();
      const closing = token.startsWith("</");
      if (tag === "br") {
        if (openAnchor !== undefined) {
          openAnchor.textParts.push("\n");
        } else {
          out.push({ type: "text", text: "\n", style: styleOrUndefined(current) });
        }
      } else if (closing) {
        if (tag === "a" && openAnchor !== undefined) {
          out.push(anchorInline(openAnchor, ctx));
          openAnchor = undefined;
        }
        stack.pop();
        current = stack.length > 0 ? (stack[stack.length - 1]?.style ?? style) : style;
      } else if (tag === "a") {
        const hrefMatch = /href\s*=\s*["']([^"']{0,3000})["']/i.exec(token);
        const href = hrefMatch?.[1];
        stack.push({ tag, style: current });
        if (href !== undefined) {
          // Collect label text until </a>; do not emit yet. A nested <a> closes
          // the outer anchor first so its collected label is not dropped.
          if (openAnchor !== undefined) {
            out.push(anchorInline(openAnchor, ctx));
          }
          openAnchor = { href, style: current, textParts: [], valid: isValidLinkUrl(href) };
        }
      } else {
        const next = { ...current };
        if (tag === "b" || tag === "strong") next.bold = true;
        if (tag === "i" || tag === "em") next.italic = true;
        if (tag === "s" || tag === "del") next.strike = true;
        if (tag === "code") next.code = true;
        stack.push({ tag, style: next });
        current = next;
      }
    } else if (token.length > 0) {
      if (openAnchor !== undefined) {
        openAnchor.textParts.push(token);
      } else {
        out.push({ type: "text", text: token, style: styleOrUndefined(current) });
      }
    }
    m = INLINE_TAG_RE.exec(html);
  }
  if (openAnchor !== undefined) {
    out.push(anchorInline(openAnchor, ctx));
  }
  if (strippedUnknown) {
    ctx.degradations.add({
      nodeType: "html",
      from: "html",
      to: "text",
      reason: "Unrecognized inline HTML stripped to text",
      path: ctx.path,
    });
  }
  return out;
}

function coalesceText(elements: ReadonlyArray<RichTextInline>): RichTextInline[] {
  const out: RichTextInline[] = [];
  for (const el of elements) {
    const prev = out[out.length - 1];
    if (
      el.type === "text" &&
      prev !== undefined &&
      prev.type === "text" &&
      JSON.stringify(prev.style) === JSON.stringify(el.style)
    ) {
      out[out.length - 1] = { type: "text", text: prev.text + el.text, style: prev.style };
    } else {
      out.push(el);
    }
  }
  return out;
}
