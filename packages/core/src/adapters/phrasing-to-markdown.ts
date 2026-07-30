import type { Definition, PhrasingContent } from "mdast";
import { toString } from "mdast-util-to-string";

const MARKDOWN_PUNCTUATION_RE = /[\\`*_[\]()~]/g;
const CODE_NON_SPACE_RE = /[^ \r\n]/;

/**
 * Inline markdown for content bound for a Slack `markdown` block.
 *
 * Slack renders standard markdown in that block — links, bold, italic,
 * strikethrough, inline code, and images (as link text) — so flattening inlines
 * to bare text discards fidelity the destination would have carried.
 *
 * Remark removes source escapes from text nodes. Restore escapes for markdown
 * punctuation here so literal text cannot become formatting when Slack parses
 * the generated markdown block.
 */
export function phrasingToMarkdown(
  nodes: ReadonlyArray<PhrasingContent>,
  definitions: ReadonlyMap<string, Definition>,
): string {
  let out = "";
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node !== undefined) {
      out += nodeToMarkdown(node, nodes[index + 1], definitions);
    }
  }
  return out;
}

// Deliberately not an exhaustive switch: anything not named here is a single
// text run for which `toString` is already the right answer.
function nodeToMarkdown(
  node: PhrasingContent,
  next: PhrasingContent | undefined,
  definitions: ReadonlyMap<string, Definition>,
): string {
  if (node.type === "text") {
    const escaped = escapeMarkdownText(node.value);
    return node.value.endsWith("!") && startsLabelledLink(next, definitions)
      ? `${escaped.slice(0, -1)}\\!`
      : escaped;
  }
  if (node.type === "inlineCode") {
    return inlineCodeToMarkdown(node.value);
  }
  if (node.type === "strong") {
    return `**${phrasingToMarkdown(node.children, definitions)}**`;
  }
  if (node.type === "emphasis") {
    return `_${phrasingToMarkdown(node.children, definitions)}_`;
  }
  if (node.type === "delete") {
    return `~~${phrasingToMarkdown(node.children, definitions)}~~`;
  }
  if (node.type === "link") {
    return labelledLink(phrasingToMarkdown(node.children, definitions), node.url);
  }
  if (node.type === "image") {
    return `![${escapeMarkdownText(node.alt ?? "")}](${node.url})`;
  }
  if (node.type === "linkReference") {
    const url = definitions.get(node.identifier)?.url;
    const label = phrasingToMarkdown(node.children, definitions);
    return url === undefined ? label : labelledLink(label, url);
  }
  if (node.type === "imageReference") {
    const url = definitions.get(node.identifier)?.url;
    const alt = node.alt ?? "";
    return url === undefined ? escapeMarkdownText(alt) : `![${escapeMarkdownText(alt)}](${url})`;
  }
  // A hard break inside a list item would end the item, so keep the run on one line.
  if (node.type === "break") {
    return " ";
  }
  return toString(node);
}

function startsLabelledLink(
  node: PhrasingContent | undefined,
  definitions: ReadonlyMap<string, Definition>,
): boolean {
  return (
    node?.type === "link" || (node?.type === "linkReference" && definitions.has(node.identifier))
  );
}

/**
 * An autolink already reads as its own URL; wrapping it as `[url](url)` would be
 * noise, and bare URLs are what this path emitted before.
 */
function labelledLink(label: string, url: string): string {
  return label === url ? url : `[${label}](${url})`;
}

function escapeMarkdownText(value: string): string {
  return value.replace(MARKDOWN_PUNCTUATION_RE, "\\$&");
}

/**
 * A code span fence must be longer than every backtick run in its value.
 * Padding preserves boundary backticks and balanced outer spaces when the
 * generated markdown is parsed again.
 */
function inlineCodeToMarkdown(value: string): string {
  let longestRun = 0;
  let currentRun = 0;
  for (const character of value) {
    if (character === "`") {
      currentRun += 1;
      longestRun = Math.max(longestRun, currentRun);
    } else {
      currentRun = 0;
    }
  }

  const fence = "`".repeat(longestRun + 1);
  const boundaryBacktick = value.startsWith("`") || value.endsWith("`");
  const balancedBoundarySpaces =
    CODE_NON_SPACE_RE.test(value) &&
    isCodeBoundarySpace(value.at(0)) &&
    isCodeBoundarySpace(value.at(-1));
  const padding = boundaryBacktick || balancedBoundarySpaces ? " " : "";
  return `${fence}${padding}${value}${padding}${fence}`;
}

function isCodeBoundarySpace(character: string | undefined): boolean {
  return character === " " || character === "\r" || character === "\n";
}
