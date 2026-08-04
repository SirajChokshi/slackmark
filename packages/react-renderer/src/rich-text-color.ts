const SLACK_RICH_TEXT_COLOR_RE = /^#[\da-f]{6}$/i;

export function isSlackRichTextColor(value: unknown): value is string {
  return typeof value === "string" && SLACK_RICH_TEXT_COLOR_RE.test(value);
}
