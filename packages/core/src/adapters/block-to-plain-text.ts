import type { Definition, Nodes } from "mdast";
import { toString } from "mdast-util-to-string";

import { readSafeString, walkSafeAst } from "./safe-ast.js";

/**
 * Plain text for a block that had to be flattened into a single text run.
 *
 * `mdast-util-to-string` concatenates every descendant with no separator, so a
 * table collapses to "ab12" and sibling paragraphs run together as
 * "para onepara two". Flattening is already flagged as a degradation; the text
 * it leaves behind still has to be readable, so re-insert the separators the
 * structure carried.
 */
export function blockToPlainText(
  node: unknown,
  referenceText?: (identifier: string, label: string | undefined) => string,
): string {
  const type = readSafeString(node, "type");
  if (type === undefined || !isKnownNodeType(type)) {
    return unknownNodeToPlainText(node);
  }
  const includeListMarkers = referenceText === undefined || type !== "footnoteDefinition";
  try {
    return projectPlainText(node as Nodes, referenceText, includeListMarkers);
  } catch {
    return unknownNodeToPlainText(node);
  }
}

/**
 * Flatten a parser extension without trusting its shape or recursion depth.
 * Future nodes have no separator semantics yet, so readable sibling values are
 * separated instead of silently concatenated. Revisited objects are skipped.
 */
export function unknownNodeToPlainText(node: unknown): string {
  const readable: string[] = [];
  const rootType = readSafeString(node, "type") ?? "unknown";
  const result = walkSafeAst(node, (item) => {
    if (typeof item.node === "string") {
      readable.push(item.node);
      return "skip";
    }
    if (item.value !== undefined && item.value.trim().length > 0) {
      readable.push(item.value);
      return "skip";
    }
    if (item.alt !== undefined && item.alt.trim().length > 0) {
      readable.push(item.alt);
      return "skip";
    }
    if (item.children !== "array" || item.childCount === 0) {
      readable.push(`[${item.type ?? "unknown"}]`);
    }
    return "continue";
  });
  if (result.limited) {
    readable.push("[truncated]");
  }

  const text = readable
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .join(" ");
  return text.length > 0 ? text : `[${rootType}]`;
}

function projectPlainText(
  node: Nodes,
  referenceText: ((identifier: string, label: string | undefined) => string) | undefined,
  includeListMarkers: boolean,
): string {
  if (node.type === "footnoteReference" && referenceText !== undefined) {
    return referenceText(node.identifier, node.label ?? undefined);
  }
  // Parent nodes not named here concatenate children; only descend through them
  // when footnote references need substitution.
  if (node.type === "table") {
    return node.children
      .map((row) =>
        row.children
          .map((cell) => projectPlainText(cell, referenceText, includeListMarkers))
          .join(" | "),
      )
      .join("\n");
  }
  if (node.type === "list") {
    const marker = includeListMarkers ? "• " : "";
    return node.children
      .map((item) => `${marker}${projectPlainText(item, referenceText, includeListMarkers)}`)
      .join("\n");
  }
  if (
    node.type === "blockquote" ||
    node.type === "listItem" ||
    node.type === "footnoteDefinition"
  ) {
    return node.children
      .map((child) => projectPlainText(child, referenceText, includeListMarkers))
      .join("\n");
  }
  if (referenceText !== undefined && "children" in node) {
    return node.children
      .map((child) => projectPlainText(child, referenceText, includeListMarkers))
      .join("");
  }
  return toString(node);
}

/** A link or image URL that flattening is about to discard. */
export interface FlattenedUrl {
  readonly nodeType: "link" | "image";
  readonly url: string;
}

/**
 * Link and image URLs carried by a block that is about to be flattened.
 * {@link blockToPlainText} keeps only labels and alt text, so callers must
 * flag these before they disappear — silent omission is a bug even when the
 * surrounding flattening is itself already flagged.
 */
export function collectFlattenedUrls(
  node: unknown,
  into: FlattenedUrl[],
  definitions?: ReadonlyMap<string, Definition>,
): void {
  walkSafeAst(node, (item) => {
    const type = item.type;
    const url = item.url;
    if ((type === "link" || type === "image") && url !== undefined) {
      into.push({ nodeType: type, url });
    }
    const identifier = item.identifier;
    if (
      definitions !== undefined &&
      identifier !== undefined &&
      (type === "linkReference" || type === "imageReference")
    ) {
      const definition = definitions.get(identifier.toLowerCase());
      if (definition !== undefined) {
        into.push({
          nodeType: type === "linkReference" ? "link" : "image",
          url: definition.url,
        });
      }
    }
    return "continue";
  });
}

function isKnownNodeType(type: string): boolean {
  switch (type) {
    case "root":
    case "blockquote":
    case "break":
    case "code":
    case "definition":
    case "delete":
    case "emphasis":
    case "footnoteDefinition":
    case "footnoteReference":
    case "heading":
    case "html":
    case "image":
    case "imageReference":
    case "inlineCode":
    case "inlineMath":
    case "link":
    case "linkReference":
    case "list":
    case "listItem":
    case "math":
    case "paragraph":
    case "strong":
    case "table":
    case "tableCell":
    case "tableRow":
    case "text":
    case "thematicBreak":
    case "yaml":
      return true;
    default:
      return false;
  }
}
