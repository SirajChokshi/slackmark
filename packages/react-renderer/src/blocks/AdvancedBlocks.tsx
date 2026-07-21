import * as stylex from "@stylexjs/stylex";
import { useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { assertNever } from "../assert-never.js";
import { BLOCK_TYPES, type BlockType } from "../constants.js";
import { ButtonElement, ImageElement } from "../elements/Elements.js";
import { discriminator, fallbackLabel, isRecord } from "../runtime.js";
import { safeHref } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import { RichText } from "../text/RichText.js";
import { Text } from "../text/Text.js";
import type {
  AlertBlockData,
  BlockComponentProps,
  CardBlockData,
  CarouselBlockData,
  CartesianChartData,
  ContainerBlockData,
  DataTableBlockData,
  DataVisualizationBlockData,
  PlanBlockData,
  PieChartData,
  TableBlockData,
  TableCellData,
  TaskCardBlockData,
} from "../types.js";
import {
  ContextBlock,
  DividerBlock,
  FileBlock,
  HeaderBlock,
  ImageBlock,
  MarkdownBlock,
  RichTextBlock,
  SectionBlock,
  VideoBlock,
} from "./BasicBlocks.js";
import { ActionsBlock, ContextActionsBlock, InputBlock } from "./InteractiveBlocks.js";

const CHART_COLORS = [
  "#1d9bd1",
  "#2eb67d",
  "#ecb22e",
  "#e01e5a",
  "#611f69",
  "#4a154b",
  "#36c5f0",
  "#f26130",
  "#0b4c8c",
  "#148567",
  "#a3023f",
  "#7c3085",
] as const;

interface AdvancedFrameProps {
  readonly blockId?: string | undefined;
  readonly blockType: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

function AdvancedFrame({
  blockId,
  blockType,
  children,
  className,
}: AdvancedFrameProps): ReactElement {
  const sx = stylex.props(styles.block);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockId}
      data-block-type={blockType}
    >
      {children}
    </div>
  );
}

export interface TableCellProps {
  readonly align?: "center" | "left" | "right" | undefined;
  readonly cell: TableCellData;
  readonly className?: string | undefined;
  readonly header?: boolean | undefined;
  readonly path?: string | undefined;
  readonly scope?: "col" | "row" | undefined;
  readonly wrapped?: boolean | undefined;
}

export function TableCell({
  align = "left",
  cell,
  className,
  header = false,
  path = "cell",
  scope = "col",
  wrapped = false,
}: TableCellProps): ReactElement {
  const sx = stylex.props(
    styles.tableCell,
    header && styles.tableHeader,
    wrapped && styles.tableCellWrapped,
  );
  let content: ReactNode;
  switch (cell.type) {
    case "rich_text":
      content = <RichText block={cell} path={path} />;
      break;
    case "raw_number":
      content = cell.text ?? String(cell.value);
      break;
    case "raw_text":
      content = cell.text;
      break;
    default:
      content = fallbackLabel(cell, "table cell");
  }
  return header ? (
    <th
      {...sx}
      className={joinClassNames(sx.className, className)}
      scope={scope}
      style={{ textAlign: align }}
    >
      {content}
    </th>
  ) : (
    <td {...sx} className={joinClassNames(sx.className, className)} style={{ textAlign: align }}>
      {content}
    </td>
  );
}

interface TableViewProps {
  readonly caption?: string | undefined;
  readonly columnSettings?: TableBlockData["column_settings"];
  readonly header: boolean;
  readonly path: string;
  readonly rowHeaderColumnIndex?: number | undefined;
  readonly rows: readonly (readonly TableCellData[])[];
}

function TableView({
  caption,
  columnSettings,
  header,
  path,
  rowHeaderColumnIndex,
  rows,
}: TableViewProps): ReactElement {
  return (
    <div {...stylex.props(styles.tableScroller)}>
      <table {...stylex.props(styles.table)}>
        {caption === undefined ? null : (
          <caption {...stylex.props(styles.visuallyHidden)}>{caption}</caption>
        )}
        {header ? (
          <thead>
            <tr>
              {(rows[0] ?? []).map((cell, index) => (
                <TableCell
                  align={columnSettings?.[index]?.align}
                  cell={cell}
                  header
                  key={`header-${String(index)}`}
                  path={`${path}[0][${String(index)}]`}
                  wrapped={columnSettings?.[index]?.is_wrapped}
                />
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.slice(header ? 1 : 0).map((row, rowIndex) => {
            const sourceIndex = rowIndex + (header ? 1 : 0);
            return (
              <tr key={`row-${String(sourceIndex)}`}>
                {row.map((cell, cellIndex) => (
                  <TableCell
                    align={columnSettings?.[cellIndex]?.align}
                    cell={cell}
                    header={cellIndex === rowHeaderColumnIndex}
                    key={`cell-${String(cellIndex)}`}
                    path={`${path}[${String(sourceIndex)}][${String(cellIndex)}]`}
                    scope="row"
                    wrapped={columnSettings?.[cellIndex]?.is_wrapped}
                  />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TableBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<TableBlockData>): ReactElement {
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <TableView
        columnSettings={block.column_settings}
        header
        path={`${path}.rows`}
        rows={block.rows}
      />
    </AdvancedFrame>
  );
}

export function DataTableBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<DataTableBlockData>): ReactElement {
  const requestedPageSize = block.page_size ?? 5;
  const pageSize =
    Number.isFinite(requestedPageSize) && requestedPageSize > 0
      ? Math.max(1, Math.trunc(requestedPageSize))
      : 5;
  const dataRows = block.rows.slice(1);
  const pageCount = Math.max(1, Math.ceil(dataRows.length / pageSize));
  const [page, setPage] = useState(0);
  const safePage = Math.min(page, pageCount - 1);
  const visibleRows = [
    block.rows[0] ?? [],
    ...dataRows.slice(safePage * pageSize, (safePage + 1) * pageSize),
  ];

  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <TableView
        caption={block.caption}
        header
        path={`${path}.rows`}
        rowHeaderColumnIndex={block.row_header_column_index ?? 0}
        rows={visibleRows}
      />
      {pageCount <= 1 ? null : (
        <div {...stylex.props(styles.actions, styles.smallText)}>
          <button
            {...stylex.props(styles.button, styles.iconButton)}
            disabled={safePage === 0}
            onClick={() => {
              setPage((current) => Math.max(0, current - 1));
            }}
            type="button"
          >
            Previous
          </button>
          <span>
            Page {safePage + 1} of {pageCount}
          </span>
          <button
            {...stylex.props(styles.button, styles.iconButton)}
            disabled={safePage === pageCount - 1}
            onClick={() => {
              setPage((current) => Math.min(pageCount - 1, current + 1));
            }}
            type="button"
          >
            Next
          </button>
        </div>
      )}
    </AdvancedFrame>
  );
}

function valueExtent(values: readonly number[]): {
  readonly max: number;
  readonly min: number;
} {
  let min = 0;
  let max = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { max, min };
}

function chartY(value: number, min: number, max: number): number {
  const range = max - min || 1;
  return 160 - ((value - min) / range) * 140;
}

type CartesianSeries = CartesianChartData["series"][number];
type CartesianPoint = CartesianSeries["data"][number];

function pointsInCategoryOrder(
  series: CartesianSeries,
  categories: readonly string[],
): readonly CartesianPoint[] {
  const pointsByLabel = new Map(series.data.map((point) => [point.label, point]));
  return categories.flatMap((category) => {
    const point = pointsByLabel.get(category);
    return point === undefined ? [] : [point];
  });
}

function CartesianChart({
  chart,
  title,
}: {
  readonly chart: CartesianChartData;
  readonly title: string;
}): ReactElement {
  const categories = chart.axis_config.categories;
  const orderedSeries = chart.series.map((series) => ({
    points: pointsInCategoryOrder(series, categories),
    series,
  }));
  const values = orderedSeries.flatMap(({ points }) => points.map((point) => point.value));
  const { min, max } = valueExtent(values);
  if (chart.type === "bar") {
    const groupWidth = 480 / Math.max(categories.length, 1);
    const barWidth = Math.max(2, (groupWidth - 8) / Math.max(chart.series.length, 1));
    return (
      <svg aria-label={title} role="img" viewBox="0 0 500 190">
        <line stroke="#b7b7b7" x1="10" x2="490" y1="160" y2="160" />
        {orderedSeries.flatMap(({ points, series }, seriesIndex) =>
          points.map((point, categoryIndex) => {
            const y = chartY(point.value, min, max);
            return (
              <rect
                data-category={point.label}
                fill={CHART_COLORS[seriesIndex % CHART_COLORS.length]}
                height={160 - y}
                key={`${series.name}-${point.label}`}
                rx="2"
                width={barWidth}
                x={10 + categoryIndex * groupWidth + seriesIndex * barWidth}
                y={y}
              />
            );
          }),
        )}
      </svg>
    );
  }
  return (
    <svg aria-label={title} role="img" viewBox="0 0 500 190">
      <line stroke="#b7b7b7" x1="10" x2="490" y1="160" y2="160" />
      {orderedSeries.map(({ points: orderedPoints, series }, seriesIndex) => {
        const points = orderedPoints
          .map((point, categoryIndex) => {
            const x = 10 + (categoryIndex * 480) / Math.max(categories.length - 1, 1);
            return `${String(x)},${String(chartY(point.value, min, max))}`;
          })
          .join(" ");
        const color = CHART_COLORS[seriesIndex % CHART_COLORS.length] ?? "#1d9bd1";
        return chart.type === "area" ? (
          <polygon
            fill={color}
            fillOpacity="0.18"
            key={series.name}
            points={`10,160 ${points} 490,160`}
            stroke={color}
            strokeWidth="2"
          />
        ) : (
          <polyline
            fill="none"
            key={series.name}
            points={points}
            stroke={color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
        );
      })}
    </svg>
  );
}

function PieChart({
  chart,
  title,
}: {
  readonly chart: PieChartData;
  readonly title: string;
}): ReactElement {
  const values = chart.segments.map((segment) =>
    Number.isFinite(segment.value) ? Math.max(0, segment.value) : 0,
  );
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return (
      <div
        {...stylex.props(styles.unhandled)}
        aria-label={`${title}: no chart data`}
        data-empty-chart
        role="img"
      >
        No chart data
      </div>
    );
  }
  let cursor = 0;
  const stops = chart.segments.map((_, index) => {
    const start = cursor;
    cursor += ((values[index] ?? 0) / total) * 100;
    const color = CHART_COLORS[index % CHART_COLORS.length] ?? "#1d9bd1";
    return `${color} ${String(start)}% ${String(cursor)}%`;
  });
  const pieStyle: CSSProperties = {
    background: `conic-gradient(${stops.join(", ")})`,
    borderRadius: "50%",
    height: 180,
    width: 180,
  };
  return (
    <div aria-label={title} role="img" style={pieStyle}>
      <span {...stylex.props(styles.visuallyHidden)}>{title}</span>
    </div>
  );
}

const CARTESIAN_CHART_TYPES = {
  area: true,
  bar: true,
  line: true,
} as const satisfies Readonly<Record<CartesianChartData["type"], true>>;

/**
 * Runtime payloads may carry chart shapes this renderer does not know;
 * validation no longer runs before render, so gate on the fields each chart
 * component dereferences instead of assuming every non-pie chart is
 * Cartesian.
 */
function isPieChart(value: unknown): value is PieChartData {
  return isRecord(value) && value["type"] === "pie" && Array.isArray(value["segments"]);
}

function isCartesianChart(value: unknown): value is CartesianChartData {
  if (!isRecord(value)) {
    return false;
  }
  const type = value["type"];
  if (typeof type !== "string" || !(type in CARTESIAN_CHART_TYPES)) {
    return false;
  }
  const axisConfig = value["axis_config"];
  return (
    Array.isArray(value["series"]) &&
    isRecord(axisConfig) &&
    Array.isArray(axisConfig["categories"])
  );
}

export function DataVisualizationBlock({
  block,
  className,
}: BlockComponentProps<DataVisualizationBlockData>): ReactElement {
  const chart: unknown = block.chart;
  let content: ReactNode;
  let legendLabels: readonly string[];
  if (isPieChart(chart)) {
    content = <PieChart chart={chart} title={block.title} />;
    legendLabels = chart.segments.map((segment) => segment.label);
  } else if (isCartesianChart(chart)) {
    content = <CartesianChart chart={chart} title={block.title} />;
    legendLabels = chart.series.map((series) => series.name);
  } else {
    content = (
      <div
        {...stylex.props(styles.unhandled)}
        data-unhandled-chart-type={discriminator(chart) ?? "unknown"}
      >
        {fallbackLabel(chart, "chart")}
      </div>
    );
    legendLabels = [];
  }
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.chart)}>
        <strong>{block.title}</strong>
        {content}
        <div {...stylex.props(styles.chartLegend)}>
          {legendLabels.map((label, index) => (
            <span {...stylex.props(styles.chartLegendItem)} key={label}>
              <span
                {...stylex.props(styles.colorSwatch)}
                aria-hidden="true"
                style={{
                  backgroundColor: CHART_COLORS[index % CHART_COLORS.length] ?? "#1d9bd1",
                }}
              />
              {label}
            </span>
          ))}
        </div>
      </div>
    </AdvancedFrame>
  );
}

export function CardBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<CardBlockData>): ReactElement {
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.card)}>
        {block.hero_image === undefined ? null : (
          <ImageElement
            className={stylex.props(styles.cardHero).className}
            element={block.hero_image}
            path={`${path}.hero_image`}
          />
        )}
        <div {...stylex.props(styles.cardContent)}>
          {block.icon === undefined &&
          block.slack_icon === undefined &&
          block.title === undefined &&
          block.subtitle === undefined ? null : (
            <div {...stylex.props(styles.cardHeading)}>
              {block.icon === undefined ? (
                block.slack_icon === undefined ? null : (
                  <span aria-hidden="true">◆</span>
                )
              ) : (
                <ImageElement
                  className={stylex.props(styles.cardIcon).className}
                  element={block.icon}
                  path={`${path}.icon`}
                />
              )}
              <div>
                {block.title === undefined ? null : (
                  <Text
                    className={stylex.props(styles.cardTitle).className}
                    path={`${path}.title`}
                    text={block.title}
                  />
                )}
                {block.subtitle === undefined ? null : (
                  <Text
                    className={stylex.props(styles.smallText).className}
                    path={`${path}.subtitle`}
                    text={block.subtitle}
                  />
                )}
              </div>
            </div>
          )}
          {block.body === undefined ? null : <Text path={`${path}.body`} text={block.body} />}
          {block.subtext === undefined ? null : (
            <Text
              className={stylex.props(styles.smallText).className}
              path={`${path}.subtext`}
              text={block.subtext}
            />
          )}
        </div>
        {block.actions === undefined ? null : (
          <div {...stylex.props(styles.cardActions)}>
            {block.actions.map((action, index) => (
              <ButtonElement
                blockId={block.block_id}
                element={action}
                key={`${action.action_id ?? "button"}-${String(index)}`}
                path={`${path}.actions[${String(index)}]`}
              />
            ))}
          </div>
        )}
      </div>
    </AdvancedFrame>
  );
}

export function CarouselBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<CarouselBlockData>): ReactElement {
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.carousel)}>
        {block.elements.map((card, index) => (
          <CardBlock
            block={card}
            className={stylex.props(styles.carouselCard).className}
            key={`${card.block_id ?? "card"}-${String(index)}`}
            path={`${path}.elements[${String(index)}]`}
          />
        ))}
      </div>
    </AdvancedFrame>
  );
}

export function AlertBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<AlertBlockData>): ReactElement {
  const level = block.level ?? "default";
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div
        {...stylex.props(
          styles.alert,
          level === "info" && styles.alertInfo,
          level === "warning" && styles.alertWarning,
          level === "error" && styles.alertError,
          level === "success" && styles.alertSuccess,
        )}
      >
        <span aria-hidden="true">
          {level === "warning" ? "⚠" : level === "error" ? "!" : level === "success" ? "✓" : "i"}
        </span>
        <Text path={`${path}.text`} text={block.text} />
      </div>
    </AdvancedFrame>
  );
}

export function TaskCardBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<TaskCardBlockData>): ReactElement {
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.task)}>
        <div {...stylex.props(styles.taskHeading)}>
          <span aria-hidden="true">
            {block.status === "complete"
              ? "✓"
              : block.status === "error"
                ? "!"
                : block.status === "in_progress"
                  ? "◌"
                  : "○"}
          </span>
          <span>{block.title}</span>
          <span {...stylex.props(styles.taskStatus)}>{block.status}</span>
        </div>
        {block.details === undefined ? null : (
          <RichText block={block.details} path={`${path}.details`} />
        )}
        {block.output === undefined ? null : (
          <RichText block={block.output} path={`${path}.output`} />
        )}
        {block.sources === undefined ? null : (
          <div {...stylex.props(styles.context)}>
            {block.sources.map((source) => {
              const href = safeHref(source.url);
              return href === undefined ? (
                <span key={source.url}>{source.text}</span>
              ) : (
                <a {...stylex.props(styles.link)} href={href} key={source.url} rel="noreferrer">
                  {source.text}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </AdvancedFrame>
  );
}

export function PlanBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<PlanBlockData>): ReactElement {
  const tasks = block.tasks ?? [];
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.plan)}>
        <strong>{block.title}</strong>
        {tasks.map((task, index) => (
          <TaskCardBlock
            block={task}
            key={`${task.task_id}-${String(index)}`}
            path={`${path}.tasks[${String(index)}]`}
          />
        ))}
      </div>
    </AdvancedFrame>
  );
}

function ContainerChild({
  block,
  path,
}: {
  readonly block: ContainerBlockData["child_blocks"][number];
  readonly path: string;
}): ReactElement {
  const runtimeType = discriminator(block as unknown);
  if (runtimeType === undefined || !BLOCK_TYPES.includes(runtimeType as BlockType)) {
    return (
      <div
        {...stylex.props(styles.unhandled)}
        data-block-type={runtimeType ?? "unknown"}
        data-unhandled-block
      >
        {fallbackLabel(block, "Slack block")}
      </div>
    );
  }
  switch (block.type) {
    case "actions":
      return <ActionsBlock block={block} path={path} />;
    case "alert":
      return <AlertBlock block={block} path={path} />;
    case "card":
      return <CardBlock block={block} path={path} />;
    case "carousel":
      return <CarouselBlock block={block} path={path} />;
    case "container":
      return <ContainerBlock block={block} path={path} />;
    case "context":
      return <ContextBlock block={block} path={path} />;
    case "context_actions":
      return <ContextActionsBlock block={block} path={path} />;
    case "data_table":
      return <DataTableBlock block={block} path={path} />;
    case "data_visualization":
      return <DataVisualizationBlock block={block} path={path} />;
    case "divider":
      return <DividerBlock block={block} path={path} />;
    case "file":
      return <FileBlock block={block} path={path} />;
    case "header":
      return <HeaderBlock block={block} path={path} />;
    case "image":
      return <ImageBlock block={block} path={path} />;
    case "input":
      return <InputBlock block={block} path={path} />;
    case "markdown":
      return <MarkdownBlock block={block} path={path} />;
    case "plan":
      return <PlanBlock block={block} path={path} />;
    case "rich_text":
      return <RichTextBlock block={block} path={path} />;
    case "section":
      return <SectionBlock block={block} path={path} />;
    case "table":
      return <TableBlock block={block} path={path} />;
    case "task_card":
      return <TaskCardBlock block={block} path={path} />;
    case "video":
      return <VideoBlock block={block} path={path} />;
  }
  return assertNever(block);
}

function ContainerHeaderContents({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  return (
    <>
      {block.icon === undefined ? null : (
        <ImageElement
          className={stylex.props(styles.cardIcon).className}
          element={block.icon}
          path={`${path}.icon`}
        />
      )}
      <div>
        {block.rich_text_title === undefined ? (
          block.title === undefined ? null : (
            <strong>{block.title.text}</strong>
          )
        ) : (
          <RichText block={block.rich_text_title} path={`${path}.rich_text_title`} />
        )}
        {block.subtitle === undefined ? null : (
          <div {...stylex.props(styles.smallText)}>{block.subtitle.text}</div>
        )}
      </div>
    </>
  );
}

function ContainerBody({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  return (
    <div {...stylex.props(styles.containerBody)}>
      {block.child_blocks.map((child, index) => (
        <ContainerChild
          block={child}
          key={`${child.type}-${child.block_id ?? String(index)}`}
          path={`${path}.child_blocks[${String(index)}]`}
        />
      ))}
    </div>
  );
}

function ContainerHeader({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  return (
    <div
      {...stylex.props(
        styles.containerHeader,
        block.has_header_divider === true && styles.containerHeaderDivider,
      )}
    >
      <ContainerHeaderContents block={block} path={path} />
    </div>
  );
}

export function ContainerBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ContainerBlockData>): ReactElement {
  return (
    <AdvancedFrame blockId={block.block_id} blockType={block.type} className={className}>
      {block.is_collapsible === true ? (
        <details {...stylex.props(styles.container)} open={block.default_collapsed !== true}>
          <summary
            {...stylex.props(
              styles.containerHeader,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            <ContainerHeaderContents block={block} path={path} />
          </summary>
          <ContainerBody block={block} path={path} />
        </details>
      ) : (
        <div {...stylex.props(styles.container)}>
          <ContainerHeader block={block} path={path} />
          <ContainerBody block={block} path={path} />
        </div>
      )}
    </AdvancedFrame>
  );
}
