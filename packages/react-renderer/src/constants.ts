import type { ContainerBlockData } from "./types.js";

export const BLOCK_ID_MAX_CHARS = 255;
export const MESSAGE_MAX_BLOCKS = 50;
export const VIEW_MAX_BLOCKS = 100;

export const TEXT_OBJECT_MAX_CHARS = 3000;
export const SECTION_TEXT_MAX_CHARS = 3000;
export const SECTION_FIELD_MAX_CHARS = 2000;
export const SECTION_FIELDS_MAX = 10;
export const HEADER_TEXT_MAX_CHARS = 150;
export const HEADER_LEVEL_MAX = 4;
export const IMAGE_URL_MAX_CHARS = 3000;
export const IMAGE_ALT_MAX_CHARS = 2000;
export const IMAGE_TITLE_MAX_CHARS = 2000;
export const CONTEXT_ELEMENTS_MAX = 10;
export const ACTION_ELEMENTS_MAX = 25;
export const CONTEXT_ACTION_ELEMENTS_MAX = 5;
/** https://docs.slack.dev/reference/block-kit/blocks/markdown-block */
export const MARKDOWN_CUMULATIVE_MAX_CHARS = 12_000;
/**
 * Markdown below this nesting depth is rendered structurally. Deeper
 * subtrees preserve their source as text, and compact blockquote/list
 * structures above the same ceiling stop during canonical tokenization.
 */
export const MARKDOWN_STRUCTURE_DEPTH_MAX = 64;
/**
 * Caps canonical attention/strikethrough sequences before micromark resolves
 * them. At Slack's 12k aggregate text limit, more than 1,024 sequences means
 * delimiter syntax occupies at least 8.5% of the payload.
 */
export const MARKDOWN_DELIMITER_SEQUENCE_MAX = 1_024;

export const BUTTON_TEXT_MAX_CHARS = 75;
export const BUTTON_URL_MAX_CHARS = 3000;
export const BUTTON_VALUE_MAX_CHARS = 2000;
export const ACTION_ID_MAX_CHARS = 255;
// https://docs.slack.dev/reference/block-kit/block-elements/plain-text-input-element
export const PLAIN_TEXT_INPUT_MIN_LENGTH_MIN = 0;
export const PLAIN_TEXT_INPUT_MAX_LENGTH_MIN = 1;
export const PLAIN_TEXT_INPUT_LENGTH_MAX = 3000;

export const TABLE_MAX_ROWS = 100;
export const TABLE_MAX_COLUMNS = 20;
export const TABLE_MAX_CHARS = 10_000;
export const DATA_TABLE_MAX_ROWS = 201;
export const DATA_TABLE_MAX_CHARS = 20_000;
export const DATA_TABLE_PAGE_SIZE_MAX = 100;

export const CHART_TITLE_MAX_CHARS = 50;
export const CHART_SERIES_MAX = 12;
export const CHART_SEGMENTS_MAX = 12;
export const CHART_POINTS_MAX = 20;
export const CHART_LABEL_MAX_CHARS = 20;
export const CHART_AXIS_LABEL_MAX_CHARS = 50;

// Chart geometry measured in the Block Kit Builder on 2026-07-21; see
// packages/react-renderer/docs/slack-style-baseline.md ("Chart plot
// geometry"). Slack draws charts at absolute pixel coordinates and reflows
// per container width instead of scaling a viewBox.
export const CHART_CARD_MIN_WIDTH = 400;
export const CHART_CARD_MAX_WIDTH = 624;
/** Card horizontal padding (12px × 2) plus borders (1px × 2). */
export const CHART_SVG_INSET = 26;
export const CHART_SVG_HEIGHT = 360;
/** Left gutter reserved for y ticks and the rotated y-axis label. */
export const CHART_PLOT_GUTTER = 74;
export const CHART_PLOT_TOP = 9;
export const CHART_PLOT_BOTTOM = 334;
/**
 * Line and area plots end where the last category label still fits: 3px
 * short of the SVG edge less half the label's advance width (measured
 * 2026-09-06 across 3- and 6-point charts; Slack measures the label with the
 * canvas at the tick font).
 */
export const CHART_LAST_LABEL_MARGIN = 3;
/**
 * Slack measures tick labels with the body font (Slack-Lato) even though the
 * ticks themselves render Lato-first (tokens.chartTickFontFamily): the
 * Builder's label boxes are 19.812px for "Jun" where Lato advances 20.228px.
 */
export const CHART_TICK_MEASURE_FONT = "13px Slack-Lato, appleLogo, sans-serif";
/** Server-side stand-in for the tick label advance width (Lato 13px averages ~6.7px a glyph). */
export const CHART_TICK_GLYPH_ESTIMATE = 6.7;
export const PIE_CENTER_Y = 180;
export const PIE_RADIUS = 144;

export const CARD_TITLE_MAX_CHARS = 150;
export const CARD_BODY_MAX_CHARS = 200;
export const CARD_ACTIONS_MAX = 3;
export const CAROUSEL_CARDS_MAX = 10;
export const ALERT_TEXT_MAX_CHARS = 200;
export const CONTAINER_CHILDREN_MAX = 10;
export const CONTAINER_TITLE_MAX_CHARS = 150;
export const RICH_TEXT_LIST_INDENT_MAX = 8;

export const CONTAINER_CHILD_TYPES: Readonly<
  Record<ContainerBlockData["child_blocks"][number]["type"], true>
> = {
  actions: true,
  context: true,
  divider: true,
  file: true,
  header: true,
  image: true,
  input: true,
  rich_text: true,
  section: true,
  table: true,
  video: true,
};

export const BLOCK_TYPES = [
  "actions",
  "alert",
  "card",
  "carousel",
  "container",
  "context",
  "context_actions",
  "data_table",
  "data_visualization",
  "divider",
  "file",
  "header",
  "image",
  "input",
  "markdown",
  "plan",
  "rich_text",
  "section",
  "table",
  "task_card",
  "video",
] as const;
