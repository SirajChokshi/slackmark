/**
 * Named Slack Block Kit limits.
 * Sources: https://docs.slack.dev/block-kit and block reference pages (July 2026 research).
 */

/** https://docs.slack.dev/block-kit */
export const MAX_BLOCKS_PER_MESSAGE = 50;

/** https://docs.slack.dev/reference/block-kit/blocks */
export const BLOCK_ID_MAX_CHARS = 255;

/** https://docs.slack.dev/reference/block-kit/blocks/section-block */
export const SECTION_TEXT_MAX_CHARS = 3000;

/** https://docs.slack.dev/reference/block-kit/blocks/section-block */
export const SECTION_FIELDS_MAX = 10;

/** https://docs.slack.dev/reference/block-kit/blocks/section-block */
export const SECTION_FIELD_TEXT_MAX_CHARS = 2000;

/** https://docs.slack.dev/reference/block-kit/blocks/header-block */
export const HEADER_TEXT_MAX_CHARS = 150;

/** https://docs.slack.dev/reference/block-kit/blocks/header-block */
export const HEADER_LEVEL_MAX = 4;

/** https://docs.slack.dev/reference/block-kit/blocks/image-block */
export const IMAGE_URL_MAX_CHARS = 3000;

/** https://docs.slack.dev/reference/block-kit/blocks/image-block */
export const IMAGE_ALT_MAX_CHARS = 2000;

/** slackmark renderer safety limit for retained/uploaded image bytes. */
export const RENDERED_IMAGE_MAX_BYTES: number = 10 * 1024 * 1024;

/** Portable filename component limit used by renderer output validation. */
export const RENDERED_IMAGE_FILENAME_MAX_CHARS = 255;

/** Defensive upper bound for Slack file IDs returned by uploaders. */
export const SLACK_FILE_ID_MAX_CHARS = 255;

/** https://docs.slack.dev/reference/block-kit/blocks/context-block */
export const CONTEXT_ELEMENTS_MAX = 10;

/** https://docs.slack.dev/reference/block-kit/blocks/markdown-block */
export const MARKDOWN_CUMULATIVE_MAX_CHARS = 12_000;

/** https://docs.slack.dev/reference/block-kit/blocks/table-block */
export const TABLE_MAX_ROWS = 100;

/** https://docs.slack.dev/reference/block-kit/blocks/table-block */
export const TABLE_MAX_COLS = 20;

/** https://docs.slack.dev/reference/block-kit/blocks/table-block */
export const TABLE_CELL_CHARS_MAX = 10_000;

/**
 * `raw_text.text` / `raw_number.text` declare `minLength: 1`; a blank markdown
 * cell must be padded or Slack rejects the payload with `invalid_blocks`.
 * https://docs.slack.dev/reference/block-kit/blocks/data-table-block
 */
export const TABLE_CELL_MIN_CHARS = 1;

/** Spec decision: prefer `table` up to this many rows (incl. header). */
export const TABLE_PREFERRED_MAX_ROWS = 50;

/** https://docs.slack.dev/reference/block-kit/blocks/data-table-block */
export const DATA_TABLE_MAX_DATA_ROWS = 200;

/** https://docs.slack.dev/reference/block-kit/blocks/data-table-block */
export const DATA_TABLE_CELL_CHARS_MAX = 20_000;

/** Spec decision: caption is required but unbounded in Slack's docs; match header. */
export const DATA_TABLE_CAPTION_MAX_CHARS = 150;

/** https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block */
export const CHART_TITLE_MAX_CHARS = 50;

/** https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block */
export const CHART_LABEL_MAX_CHARS = 20;

/** https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block */
export const CHART_SEGMENTS_MAX = 12;

/** https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block */
export const CHART_SERIES_MAX = 12;

/** https://docs.slack.dev/reference/block-kit/blocks/data-visualization-block */
export const CHART_POINTS_MAX = 20;

/**
 * Community-reported cap (ENG-4936); not in official docs.
 * Enforced defensively with degradation.
 */
export const DATA_VISUALIZATION_MAX_PER_MESSAGE = 2;

/** https://docs.slack.dev/reference/methods/chat.postMessage#truncating */
export const MESSAGE_TEXT_SAFETY_MAX_CHARS = 40_000;

/** Undocumented; defensive clamp for rich_text_list.indent. */
export const RICH_TEXT_LIST_INDENT_MAX = 6;

/** https://docs.slack.dev/reference/block-kit/blocks/container-block */
export const CONTAINER_CHILDREN_MAX = 10;

/** https://docs.slack.dev/reference/block-kit/blocks/container-block */
export const CONTAINER_TITLE_MAX_CHARS = 150;

/** Cell wrap heuristic for table column_settings.is_wrapped. */
export const TABLE_CELL_WRAP_THRESHOLD = 40;

export const ELLIPSIS = "…";
