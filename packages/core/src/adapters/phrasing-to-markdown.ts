import type { Definition, PhrasingContent } from "mdast";
import { toString } from "mdast-util-to-string";

/**
 * Inline markdown for content bound for a Slack `markdown` block.
 *
 * Slack renders standard markdown in that block — links, bold, italic,
 * strikethrough, inline code, and images (as link text) — so flattening inlines
 * to bare text discards fidelity the destination would have carried.
 *
 * Text nodes pass through unescaped, exactly as they did when this content was
 * flattened wholesale. This only re-adds syntax around nodes that already
 * carried that meaning in the source, so a document with no links converts
 * byte-identically to before.
 */
export function phrasingToMarkdown(
  nodes: ReadonlyArray<PhrasingContent>,
  definitions: ReadonlyMap<string, Definition>,
): string {
  let out = "";
  for (const node of nodes) {
    out += nodeToMarkdown(node, definitions);
  }
  return out;
}

// Deliberately not an exhaustive switch: anything not named here is a single
// text run for which `toString` is already the right answer.
function nodeToMarkdown(
  node: PhrasingContent,
  definitions: ReadonlyMap<string, Definition>,
): string {
  if (node.type === "text") {
    return node.value;
  }
  if (node.type === "inlineCode") {
    return `\`${node.value}\``;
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
    return `![${node.alt ?? ""}](${node.url})`;
  }
  if (node.type === "linkReference") {
    const url = definitions.get(node.identifier)?.url;
    const label = phrasingToMarkdown(node.children, definitions);
    return url === undefined ? label : labelledLink(label, url);
  }
  if (node.type === "imageReference") {
    const url = definitions.get(node.identifier)?.url;
    const alt = node.alt ?? "";
    return url === undefined ? alt : `![${alt}](${url})`;
  }
  // A hard break inside a list item would end the item, so keep the run on one line.
  if (node.type === "break") {
    return " ";
  }
  return toString(node);
}

/**
 * An autolink already reads as its own URL; wrapping it as `[url](url)` would be
 * noise, and bare URLs are what this path emitted before.
 */
function labelledLink(label: string, url: string): string {
  return label === url ? url : `[${label}](${url})`;
}
