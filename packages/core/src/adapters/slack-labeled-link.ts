import type { Link, PhrasingContent, Text } from "mdast";

import { IMAGE_URL_MAX_CHARS } from "../constants.js";

const HTTP_URL_RE = /^(https?:|mailto:)/i;
const SLACK_LINK_URL_RE = /^(?:https?:|mailto:)[^\s<>|]+$/i;
const WHITESPACE_CHARACTER_RE = /\s/u;

export interface ParsedSlackLabeledLink {
  readonly url: string;
  readonly label: string;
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

export function parseSlackLabeledLink(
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

/**
 * Slack rich-text links reject active mrkdwn delimiters and control characters.
 * Validate before a parser-provided URL reaches emitted Block Kit JSON.
 */
export function isValidLinkUrl(url: string): boolean {
  if (url.length === 0 || url.length > IMAGE_URL_MAX_CHARS || !HTTP_URL_RE.test(url)) {
    return false;
  }
  for (const character of url) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      character === "|" ||
      character === "<" ||
      character === ">" ||
      WHITESPACE_CHARACTER_RE.test(character) ||
      codePoint <= 31 ||
      codePoint === 127
    ) {
      return false;
    }
  }
  return true;
}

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

function isValidSlackLinkLabel(label: string): boolean {
  if (label.length === 0 || label.length > 300 || label.startsWith(" ") || label.endsWith(" ")) {
    return false;
  }
  for (const character of label) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      character === "<" ||
      character === ">" ||
      character === "|" ||
      (character !== " " && WHITESPACE_CHARACTER_RE.test(character)) ||
      codePoint <= 31 ||
      codePoint === 127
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
