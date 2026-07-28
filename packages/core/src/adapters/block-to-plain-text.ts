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
  const includeListMarkers = referenceText === undefined || node.type !== "footnoteDefinition";
  return projectPlainText(node, referenceText, includeListMarkers);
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
