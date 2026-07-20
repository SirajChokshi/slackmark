/**
 * Slack Block Kit types used by gfm-to-slack, including 2025–2026 blocks
 * that may lag behind `@slack/types`.
 */

export interface PlainTextObject {
  readonly type: "plain_text";
  readonly text: string;
  readonly emoji?: boolean;
}

export interface MrkdwnTextObject {
  readonly type: "mrkdwn";
  readonly text: string;
  readonly verbatim?: boolean;
}

export type TextObject = PlainTextObject | MrkdwnTextObject;

export interface RichTextStyle {
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly strike?: boolean;
  readonly code?: boolean;
  readonly underline?: boolean;
}

export interface RichTextText {
  readonly type: "text";
  readonly text: string;
  readonly style?: RichTextStyle | undefined;
}

export interface RichTextLink {
  readonly type: "link";
  readonly url: string;
  readonly text?: string | undefined;
  readonly style?: RichTextStyle | undefined;
}

export interface RichTextEmoji {
  readonly type: "emoji";
  readonly name: string;
  readonly unicode?: string | undefined;
}

export interface RichTextUser {
  readonly type: "user";
  readonly user_id: string;
  readonly style?: RichTextStyle | undefined;
}

export interface RichTextChannel {
  readonly type: "channel";
  readonly channel_id: string;
  readonly style?: RichTextStyle | undefined;
}

export type RichTextInline =
  | RichTextText
  | RichTextLink
  | RichTextEmoji
  | RichTextUser
  | RichTextChannel;

export interface RichTextSection {
  readonly type: "rich_text_section";
  readonly elements: ReadonlyArray<RichTextInline>;
}

export interface RichTextList {
  readonly type: "rich_text_list";
  readonly style: "bullet" | "ordered";
  readonly elements: ReadonlyArray<RichTextSection>;
  readonly indent?: number | undefined;
  readonly offset?: number | undefined;
  readonly border?: number | undefined;
}

export interface RichTextPreformatted {
  readonly type: "rich_text_preformatted";
  readonly elements: ReadonlyArray<RichTextText | RichTextLink>;
  readonly border?: number | undefined;
  readonly language?: string | undefined;
}

export interface RichTextQuote {
  readonly type: "rich_text_quote";
  readonly elements: ReadonlyArray<RichTextInline>;
  readonly border?: number | undefined;
}

export type RichTextElement = RichTextSection | RichTextList | RichTextPreformatted | RichTextQuote;

export interface RichTextBlock {
  readonly type: "rich_text";
  readonly elements: ReadonlyArray<RichTextElement>;
  readonly block_id?: string | undefined;
}

export interface HeaderBlock {
  readonly type: "header";
  readonly text: PlainTextObject;
  readonly level?: number | undefined;
  readonly block_id?: string | undefined;
}

export interface DividerBlock {
  readonly type: "divider";
  readonly block_id?: string | undefined;
}

export interface SectionBlock {
  readonly type: "section";
  readonly text?: TextObject | undefined;
  readonly fields?: ReadonlyArray<TextObject> | undefined;
  readonly block_id?: string | undefined;
}

export interface ImageBlock {
  readonly type: "image";
  readonly alt_text: string;
  readonly image_url?: string | undefined;
  readonly slack_file?: { readonly id: string } | { readonly url: string } | undefined;
  readonly title?: PlainTextObject | undefined;
  readonly block_id?: string | undefined;
}

export interface ContextBlock {
  readonly type: "context";
  readonly elements: ReadonlyArray<TextObject | ImageElement>;
  readonly block_id?: string | undefined;
}

export interface ImageElement {
  readonly type: "image";
  readonly image_url: string;
  readonly alt_text: string;
}

export interface MarkdownBlock {
  readonly type: "markdown";
  readonly text: string;
  readonly block_id?: string | undefined;
}

export interface RawTextCell {
  readonly type: "raw_text";
  readonly text: string;
}

export interface RawNumberCell {
  readonly type: "raw_number";
  readonly value: number;
  readonly text: string;
}

export type TableCell = RawTextCell | RawNumberCell | RichTextBlock;

export interface TableColumnSetting {
  readonly align?: "left" | "center" | "right" | undefined;
  readonly is_wrapped?: boolean | undefined;
}

export interface TableBlock {
  readonly type: "table";
  readonly rows: ReadonlyArray<ReadonlyArray<TableCell>>;
  readonly column_settings?: ReadonlyArray<TableColumnSetting | null> | undefined;
  readonly block_id?: string | undefined;
}

export interface DataTableBlock {
  readonly type: "data_table";
  readonly caption: string;
  readonly rows: ReadonlyArray<ReadonlyArray<TableCell>>;
  readonly page_size?: number | undefined;
  readonly row_header_column_index?: number | undefined;
  readonly block_id?: string | undefined;
}

export interface PieSegment {
  readonly label: string;
  readonly value: number;
}

export interface PieChart {
  readonly type: "pie";
  readonly segments: ReadonlyArray<PieSegment>;
}

export interface ChartDataPoint {
  readonly label: string;
  readonly value: number;
}

export interface ChartSeries {
  readonly name: string;
  readonly data: ReadonlyArray<ChartDataPoint>;
}

export interface AxisConfig {
  readonly categories: ReadonlyArray<string>;
  readonly x_label?: string | undefined;
  readonly y_label?: string | undefined;
}

export interface CartesianChart {
  readonly type: "bar" | "area" | "line";
  readonly series: ReadonlyArray<ChartSeries>;
  readonly axis_config: AxisConfig;
}

export type ChartPayload = PieChart | CartesianChart;

export interface DataVisualizationBlock {
  readonly type: "data_visualization";
  readonly title: string;
  readonly chart: ChartPayload;
  readonly block_id?: string | undefined;
}

export interface ContainerBlock {
  readonly type: "container";
  readonly title?: PlainTextObject | undefined;
  readonly rich_text_title?: RichTextBlock | undefined;
  readonly subtitle?: PlainTextObject | undefined;
  readonly child_blocks: ReadonlyArray<Block>;
  readonly width?: "narrow" | "standard" | "wide" | "full" | undefined;
  readonly is_collapsible?: boolean | undefined;
  readonly default_collapsed?: boolean | undefined;
  readonly has_header_divider?: boolean | undefined;
  readonly block_id?: string | undefined;
}

export type Block =
  | RichTextBlock
  | HeaderBlock
  | DividerBlock
  | SectionBlock
  | ImageBlock
  | ContextBlock
  | MarkdownBlock
  | TableBlock
  | DataTableBlock
  | DataVisualizationBlock
  | ContainerBlock;
