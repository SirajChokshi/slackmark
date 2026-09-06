import type {
  ActionsBlock,
  ActionsBlockElement,
  Button,
  CardBlock as SlackCardBlock,
  ConfirmationDialog,
  HeaderBlock as SlackHeaderBlock,
  KnownBlock,
  Option,
  PlainTextElement,
  RawTextElement,
  RichTextBlock as SlackRichTextBlock,
  RichTextElement,
  RichTextList as SlackRichTextList,
  RichTextPreformatted as SlackRichTextPreformatted,
  RichTextQuote as SlackRichTextQuote,
  RichTextSection as SlackRichTextSection,
  SectionBlockAccessory,
  TaskCardBlock,
  TableBlock as SlackTableBlock,
  TextObject,
  InputBlockElement,
} from "@slack/types";
import type { ReactNode } from "react";

export type DeepReadonly<T> = T extends (...arguments_: never[]) => unknown
  ? T
  : T extends readonly (infer TItem)[]
    ? readonly DeepReadonly<TItem>[]
    : T extends object
      ? {
          readonly [TKey in keyof T]:
            | DeepReadonly<T[TKey]>
            | ({} extends Pick<T, TKey> ? undefined : never);
        }
      : T;

export type BlockKitSurface = "message" | "modal" | "home";
export type BlockKitTheme = "light" | "dark";

export interface HeaderBlockData extends DeepReadonly<SlackHeaderBlock> {
  readonly level?: 1 | 2 | 3 | 4 | undefined;
}

export interface RawNumberElement {
  readonly type: "raw_number";
  readonly value: number;
  readonly text?: string | undefined;
}

export interface RichTextCitationElementData {
  readonly type: "citation";
  readonly url?: string | undefined;
  readonly text?: string | undefined;
  readonly index?: number | undefined;
  readonly details: Readonly<Record<string, unknown>>;
  readonly from_llm?: boolean | undefined;
  readonly is_slack_url?: boolean | undefined;
}

export interface RichTextReferenceElementData {
  readonly type:
    | "attachment_mention"
    | "canvas"
    | "canvas_message_unfurl"
    | "canvas_user_mention"
    | "file"
    | "list_record"
    | "message_mention"
    | "salesforce_data_field"
    | "tag"
    | "work_object_mention"
    | "workflow_mention";
  readonly id?: string | undefined;
  readonly text?: string | undefined;
  readonly url?: string | undefined;
  readonly user_id?: string | undefined;
  readonly channel_id?: string | undefined;
  readonly team_id?: string | undefined;
  readonly file_id?: string | undefined;
  readonly canvas_id?: string | undefined;
  readonly record_id?: string | undefined;
  readonly message_ts?: string | undefined;
  /** canvas_message_unfurl: the unfurled thread's root message and channel. */
  readonly root_message_channel?: string | undefined;
  readonly root_message_ts?: string | undefined;
  /** salesforce_data_field: the record whose field the client shows. */
  readonly salesforce_record_id?: string | undefined;
  readonly workflow_id?: string | undefined;
}

export type RichTextInlineElementData =
  | DeepReadonly<RichTextElement>
  | RichTextCitationElementData
  | RichTextReferenceElementData;

export interface RichTextSectionData extends Omit<DeepReadonly<SlackRichTextSection>, "elements"> {
  readonly elements: readonly RichTextInlineElementData[];
}

export interface RichTextListData extends Omit<DeepReadonly<SlackRichTextList>, "elements"> {
  readonly elements: readonly RichTextSectionData[];
  readonly offset?: number | undefined;
}

export interface RichTextQuoteData extends Omit<DeepReadonly<SlackRichTextQuote>, "elements"> {
  readonly elements: readonly RichTextInlineElementData[];
}

export interface RichTextPreformattedData extends Omit<
  DeepReadonly<SlackRichTextPreformatted>,
  "elements"
> {
  // Slack accepts the full inline union here (user/channel/emoji/date/…),
  // rendering non-text inlines as plain code text — mirror that acceptance.
  readonly elements: readonly RichTextInlineElementData[];
  readonly language?: string | undefined;
}

export type RichTextBlockElementData =
  | RichTextSectionData
  | RichTextListData
  | RichTextQuoteData
  | RichTextPreformattedData;

export interface RichTextBlockData extends Omit<DeepReadonly<SlackRichTextBlock>, "elements"> {
  readonly elements: readonly RichTextBlockElementData[];
}

export type TableCellData = DeepReadonly<RawTextElement> | RawNumberElement | RichTextBlockData;

export interface TableColumnSettings {
  readonly align?: "left" | "center" | "right" | undefined;
  readonly is_wrapped?: boolean | undefined;
}

export interface TableBlockData extends Omit<
  DeepReadonly<SlackTableBlock>,
  "rows" | "column_settings"
> {
  readonly rows: readonly (readonly TableCellData[])[];
  readonly column_settings?: readonly (TableColumnSettings | null)[] | undefined;
}

export interface DataTableBlockData {
  readonly type: "data_table";
  readonly block_id?: string | undefined;
  readonly rows: readonly (readonly TableCellData[])[];
  readonly caption: string;
  readonly page_size?: number | undefined;
  readonly row_header_column_index?: number | undefined;
}

export interface PieChartSegment {
  readonly label: string;
  readonly value: number;
}

export interface PieChartData {
  readonly type: "pie";
  readonly segments: readonly PieChartSegment[];
}

export interface CartesianChartPoint {
  readonly label: string;
  readonly value: number;
}

export interface CartesianChartSeries {
  readonly name: string;
  readonly data: readonly CartesianChartPoint[];
}

export interface ChartAxisConfig {
  readonly categories: readonly string[];
  readonly x_label?: string | undefined;
  readonly y_label?: string | undefined;
}

export interface CartesianChartData {
  readonly type: "bar" | "area" | "line";
  readonly series: readonly CartesianChartSeries[];
  readonly axis_config: ChartAxisConfig;
}

export interface DataVisualizationBlockData {
  readonly type: "data_visualization";
  readonly block_id?: string | undefined;
  readonly title: string;
  readonly chart: PieChartData | CartesianChartData;
}

export interface CardBlockData extends Omit<
  DeepReadonly<SlackCardBlock>,
  "title" | "subtitle" | "body" | "actions" | "hero_image" | "icon"
> {
  readonly hero_image?: DeepReadonly<SlackCardBlock["hero_image"]> | undefined;
  readonly icon?: DeepReadonly<SlackCardBlock["icon"]> | undefined;
  readonly title?: DeepReadonly<TextObject> | undefined;
  readonly subtitle?: DeepReadonly<TextObject> | undefined;
  readonly body?: DeepReadonly<TextObject> | undefined;
  readonly subtext?: DeepReadonly<TextObject> | undefined;
  readonly actions?: readonly DeepReadonly<Button>[] | undefined;
  readonly slack_icon?:
    | {
        readonly type: "icon";
        readonly name: string;
      }
    | undefined;
}

export interface CarouselBlockData {
  readonly type: "carousel";
  readonly block_id?: string | undefined;
  readonly elements: readonly CardBlockData[];
}

export interface PlanBlockData {
  readonly type: "plan";
  readonly block_id?: string | undefined;
  readonly title: string;
  readonly tasks?: readonly DeepReadonly<TaskCardBlock>[] | undefined;
}

type OfficialContainerChild = DeepReadonly<
  Extract<
    KnownBlock,
    {
      readonly type:
        | "actions"
        | "context"
        | "divider"
        | "file"
        | "header"
        | "image"
        | "input"
        | "rich_text"
        | "section"
        | "table"
        | "video";
    }
  >
>;

export type ContainerChildBlock =
  | OfficialContainerChild
  | HeaderBlockData
  | RichTextBlockData
  | TableBlockData;

export interface ContainerBlockData {
  readonly type: "container";
  readonly block_id?: string | undefined;
  readonly title?: DeepReadonly<PlainTextElement> | undefined;
  readonly rich_text_title?: RichTextBlockData | undefined;
  readonly subtitle?: DeepReadonly<PlainTextElement> | undefined;
  readonly child_blocks: readonly ContainerChildBlock[];
  readonly width?: "narrow" | "standard" | "wide" | "full" | undefined;
  readonly icon?: DeepReadonly<SlackCardBlock["icon"]> | undefined;
  readonly is_collapsible?: boolean | undefined;
  readonly default_collapsed?: boolean | undefined;
  readonly has_header_divider?: boolean | undefined;
}

type ReplacedOfficialBlock = DeepReadonly<
  Exclude<
    KnownBlock,
    {
      readonly type: "card" | "carousel" | "header" | "plan" | "rich_text" | "table";
    }
  >
>;

export type RenderableBlock =
  | ReplacedOfficialBlock
  | CardBlockData
  | CarouselBlockData
  | ContainerBlockData
  | DataTableBlockData
  | DataVisualizationBlockData
  | HeaderBlockData
  | PlanBlockData
  | RichTextBlockData
  | TableBlockData;

export interface BlockKitPayload {
  readonly blocks: readonly RenderableBlock[];
}

export type BlockKitData = readonly RenderableBlock[] | BlockKitPayload;
export type BlockKitInput =
  | BlockKitData
  | string
  | readonly unknown[]
  | { readonly blocks: readonly unknown[] };

export interface BlockKitAction {
  readonly actionId: string;
  readonly blockId?: string | undefined;
  readonly type: string;
  readonly value?: string | undefined;
  readonly values?: readonly string[] | undefined;
}

export interface BlockKitResolvers {
  readonly channel?: (id: string) => ReactNode | undefined;
  readonly date?: (timestamp: number, format: string) => ReactNode | undefined;
  readonly emoji?: (name: string, unicode?: string) => ReactNode | undefined;
  /**
   * Byte size of an image block's `image_url`, when the host knows it. Slack
   * prints it beside the title ("(777 B)", "(5 kB)"); the payload itself
   * carries no size, so the caption is omitted without this.
   */
  readonly imageSize?: (url: string) => number | undefined;
  readonly team?: (id: string) => ReactNode | undefined;
  readonly user?: (id: string) => ReactNode | undefined;
  readonly usergroup?: (id: string) => ReactNode | undefined;
}

export interface BlockComponentProps<TBlock> {
  readonly block: TBlock;
  readonly className?: string | undefined;
  readonly path?: string | undefined;
}

export type ActionsBlockData = DeepReadonly<ActionsBlock>;
export type AlertBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "alert" }>>;
export type ContextBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "context" }>>;
export type ContextActionsBlockData = DeepReadonly<
  Extract<KnownBlock, { readonly type: "context_actions" }>
>;
export type DividerBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "divider" }>>;
export type FileBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "file" }>>;
export type ImageBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "image" }>>;
export type InputBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "input" }>>;
export type MarkdownBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "markdown" }>>;
export type SectionBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "section" }>>;
export type TaskCardBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "task_card" }>>;
export type VideoBlockData = DeepReadonly<Extract<KnownBlock, { readonly type: "video" }>>;
export type InteractiveElementData = DeepReadonly<
  ActionsBlockElement | InputBlockElement | SectionBlockAccessory
>;
export type ButtonElementData = DeepReadonly<Button>;
/** The `confirm` object an interactive element may carry. */
export type ConfirmDialogData = DeepReadonly<ConfirmationDialog>;
export type ImageElementData = DeepReadonly<
  Extract<SectionBlockAccessory, { readonly type: "image" }>
>;
export type OptionData = DeepReadonly<Option>;
export type TextObjectData = DeepReadonly<TextObject>;

export type {
  ActionsBlock,
  AlertBlock,
  Button,
  Checkboxes,
  ContextActionsBlock,
  ContextBlock,
  DividerBlock,
  FileBlock,
  ImageBlock,
  ImageElement,
  InputBlock,
  MarkdownBlock,
  Option,
  PlainTextElement,
  PlanBlock,
  RichTextElement,
  SectionBlock,
  TaskCardBlock,
  TextObject,
  VideoBlock,
} from "@slack/types";
