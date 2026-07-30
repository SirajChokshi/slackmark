import type { Nodes } from "mdast";
import { toString } from "mdast-util-to-string";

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
  node: Nodes,
  referenceText?: (identifier: string) => string,
): string {
  if (!isKnownNodeType(node.type)) {
    return unknownNodeToPlainText(node);
  }
  const includeListMarkers = referenceText === undefined || node.type !== "footnoteDefinition";
  return projectPlainText(node, referenceText, includeListMarkers);
}

/**
 * Flatten a parser extension without trusting its shape or recursion depth.
 * Future nodes have no separator semantics yet, so readable sibling values are
 * separated instead of silently concatenated. Revisited objects are skipped.
 */
export function unknownNodeToPlainText(node: unknown): string {
  const readable: string[] = [];
  const pending: unknown[] = [node];
  const seen = new WeakSet<object>();
  const rootType = readStringProperty(node, "type") ?? "unknown";

  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current === "string") {
      readable.push(current);
      continue;
    }
    if (typeof current !== "object" || current === null || seen.has(current)) {
      continue;
    }
    seen.add(current);

    const value = readStringProperty(current, "value");
    if (value !== undefined && value.trim().length > 0) {
      readable.push(value);
      continue;
    }
    const alt = readStringProperty(current, "alt");
    if (alt !== undefined && alt.trim().length > 0) {
      readable.push(alt);
      continue;
    }
    const children = readProperty(current, "children");
    if (children.ok && pushArrayItems(children.value, pending)) {
      continue;
    }
    const type = readStringProperty(current, "type");
    if (typeof type === "string") {
      readable.push(`[${type}]`);
    }
  }

  const text = readable
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .join(" ");
  return text.length > 0 ? text : `[${rootType}]`;
}

function projectPlainText(
  node: Nodes,
  referenceText: ((identifier: string) => string) | undefined,
  includeListMarkers: boolean,
): string {
  if (node.type === "footnoteReference" && referenceText !== undefined) {
    return referenceText(node.identifier);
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
export function collectFlattenedUrls(node: unknown, into: FlattenedUrl[]): void {
  const pending: unknown[] = [node];
  const seen = new WeakSet<object>();
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === null || typeof current !== "object" || seen.has(current)) {
      continue;
    }
    seen.add(current);
    const type = readStringProperty(current, "type");
    const url = readStringProperty(current, "url");
    if ((type === "link" || type === "image") && url !== undefined) {
      into.push({ nodeType: type, url });
    }
    const children = readProperty(current, "children");
    if (children.ok) {
      pushArrayItems(children.value, pending);
    }
  }
}

type PropertyRead = { readonly ok: true; readonly value: unknown } | { readonly ok: false };

function readProperty(value: unknown, property: string): PropertyRead {
  if ((typeof value !== "object" && typeof value !== "function") || value === null) {
    return { ok: false };
  }
  try {
    return { ok: true, value: Reflect.get(value, property) };
  } catch {
    return { ok: false };
  }
}

function readStringProperty(value: unknown, property: string): string | undefined {
  const read = readProperty(value, property);
  return read.ok && typeof read.value === "string" ? read.value : undefined;
}

function pushArrayItems(value: unknown, pending: unknown[]): boolean {
  if (!Array.isArray(value)) {
    return false;
  }
  try {
    for (let index = value.length - 1; index >= 0; index -= 1) {
      pending.push(Reflect.get(value, index));
    }
    return true;
  } catch {
    return false;
  }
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
