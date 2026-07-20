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
export const MARKDOWN_CUMULATIVE_MAX_CHARS = 12_000;

export const BUTTON_TEXT_MAX_CHARS = 75;
export const BUTTON_URL_MAX_CHARS = 3000;
export const BUTTON_VALUE_MAX_CHARS = 2000;
export const ACTION_ID_MAX_CHARS = 255;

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

export const CARD_TITLE_MAX_CHARS = 150;
export const CARD_BODY_MAX_CHARS = 200;
export const CARD_ACTIONS_MAX = 3;
export const CAROUSEL_CARDS_MAX = 10;
export const ALERT_TEXT_MAX_CHARS = 200;
export const CONTAINER_CHILDREN_MAX = 10;
export const CONTAINER_TITLE_MAX_CHARS = 150;
export const RICH_TEXT_LIST_INDENT_MAX = 8;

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

export type BlockType = (typeof BLOCK_TYPES)[number];
