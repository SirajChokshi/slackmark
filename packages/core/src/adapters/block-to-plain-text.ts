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
export function blockToPlainText(node: Nodes): string {
  // Deliberately not an exhaustive switch: every node type not named here is
  // already a single text run, and `toString` is the right answer for all of them.
  if (node.type === "table") {
    return node.children
      .map((row) => row.children.map((cell) => toString(cell)).join(" | "))
      .join("\n");
  }
  if (node.type === "list") {
    return node.children.map((item) => `• ${blockToPlainText(item)}`).join("\n");
  }
  if (
    node.type === "blockquote" ||
    node.type === "listItem" ||
    node.type === "footnoteDefinition"
  ) {
    return node.children.map((child) => blockToPlainText(child)).join("\n");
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
  if (node === null || typeof node !== "object") {
    return;
  }
  const record = node as {
    readonly type?: string;
    readonly url?: string;
    readonly children?: ReadonlyArray<unknown>;
  };
  if ((record.type === "link" || record.type === "image") && typeof record.url === "string") {
    into.push({ nodeType: record.type, url: record.url });
  }
  if (record.children !== undefined) {
    for (const child of record.children) {
      collectFlattenedUrls(child, into);
    }
  }
}
