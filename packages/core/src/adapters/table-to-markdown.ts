import type { Definition, Table } from "mdast";

import { collectFlattenedUrls } from "./block-to-plain-text.js";
import { phrasingToMarkdown } from "./phrasing-to-markdown.js";

export interface SerializedTableImage {
  readonly url: string;
}

export interface TableMarkdownSerialization {
  readonly markdown: string;
  readonly images: ReadonlyArray<SerializedTableImage>;
}

/**
 * Canonical GFM table projection shared by standalone and task-list tables.
 * Image metadata lets each destination rung report its own fidelity loss.
 */
export function serializeTableToMarkdown(
  table: Table,
  definitions: ReadonlyMap<string, Definition>,
  footnoteNumbers: ReadonlyMap<string, number>,
): TableMarkdownSerialization {
  const images: SerializedTableImage[] = [];
  const rows = table.children.map((row) =>
    row.children.map((cell) => {
      const urls: Array<{ readonly nodeType: "link" | "image"; readonly url: string }> = [];
      collectFlattenedUrls(cell, urls, definitions);
      for (const item of urls) {
        if (item.nodeType === "image") {
          images.push({ url: item.url });
        }
      }
      return phrasingToMarkdown(cell.children, definitions, footnoteNumbers).replace(/\|/g, "\\|");
    }),
  );
  const header = rows[0];
  if (header === undefined) {
    return { markdown: "", images };
  }
  const separator = header.map((_cell, index) => {
    const alignment = table.align?.[index];
    if (alignment === "left") {
      return ":---";
    }
    if (alignment === "center") {
      return ":---:";
    }
    if (alignment === "right") {
      return "---:";
    }
    return "---";
  });
  return {
    markdown: [
      `| ${header.join(" | ")} |`,
      `| ${separator.join(" | ")} |`,
      ...rows.slice(1).map((row) => `| ${row.join(" | ")} |`),
    ].join("\n"),
    images,
  };
}
