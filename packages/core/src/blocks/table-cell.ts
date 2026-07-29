import type { TableCell } from "./types.js";

/** Slack counts raw cell text directly and rich-text cells by serialized size. */
export function tableCellCharCount(cell: TableCell): number {
  if (cell.type === "rich_text") {
    return JSON.stringify(cell).length;
  }
  return cell.text.length;
}
