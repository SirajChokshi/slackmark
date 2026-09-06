import * as stylex from "@stylexjs/stylex";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  CHART_CARD_MAX_WIDTH,
  CHART_CARD_MIN_WIDTH,
  CHART_LAST_LABEL_MARGIN,
  CHART_PLOT_BOTTOM,
  CHART_PLOT_GUTTER,
  CHART_PLOT_TOP,
  CHART_SVG_HEIGHT,
  CHART_SVG_INSET,
  CHART_TICK_MEASURE_FONT,
  CHART_TICK_GLYPH_ESTIMATE,
  PIE_CENTER_Y,
  PIE_RADIUS,
} from "../constants.js";
import { discriminator, fallbackLabel, isRecord } from "../runtime.js";
import {
  chartSeriesStyles,
  defaultChartSeriesStyle,
  styles,
  type ChartSeriesStyle,
} from "../styles.js";
import type {
  BlockComponentProps,
  CartesianChartData,
  DataVisualizationBlockData,
  PieChartData,
} from "../types.js";
import { Frame } from "./BasicBlocks.js";

/**
 * Slack redraws charts at absolute pixel coordinates for the current
 * container width (no SVG viewBox scaling) — measured 2026-07-21, see
 * docs/slack-style-baseline.md. The default matches the 580px Builder
 * message column: card 580 − 26 (padding + border) = 554.
 */
const DEFAULT_SVG_WIDTH = 554;

function useChartWidth(): {
  readonly ref: (node: HTMLDivElement | null) => void;
  readonly width: number;
} {
  const [width, setWidth] = useState(DEFAULT_SVG_WIDTH + CHART_SVG_INSET);
  const observerRef = useRef<ResizeObserver | undefined>(undefined);
  // Stable callback ref: an inline function would change identity every
  // render, making React detach/reattach it and churn the ResizeObserver.
  const ref = useCallback((node: HTMLDivElement | null): void => {
    observerRef.current?.disconnect();
    observerRef.current = undefined;
    if (node === null) {
      return;
    }
    const measure = (): void => {
      const next = node.getBoundingClientRect().width;
      if (next > 0) {
        setWidth(next);
      }
    };
    // Synchronous initial measurement — otherwise the chart renders at the
    // 580px default until the observer's first async callback.
    measure();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observerRef.current = observer;
  }, []);
  useEffect(() => () => observerRef.current?.disconnect(), []);
  return { ref, width };
}

/** d3-style tick step: 1/2/5 × 10^k targeting a given tick count. */
function tickStep(span: number, count: number): number {
  const step = span / Math.max(1, count);
  const power = Math.pow(10, Math.floor(Math.log10(step)));
  const error = step / power;
  if (error >= Math.sqrt(50)) {
    return power * 10;
  }
  if (error >= Math.sqrt(10)) {
    return power * 5;
  }
  if (error >= Math.SQRT2) {
    return power * 2;
  }
  return power;
}

/**
 * Nice ticks covering [min(0, dataMin), dataMax]. The Builder showed
 * 0/20/40/60/80 for a data max of 75 with the top tick as the scale
 * maximum; extending the domain to the next tick when data exceeds the
 * last tick is inferred.
 */
function niceTicks(dataMin: number, dataMax: number): readonly number[] {
  const low = Math.min(0, dataMin);
  const high = dataMax > low ? dataMax : low + 1;
  const step = tickStep(high - low, 4);
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  const ticks: number[] = [];
  for (let index = first; index <= last; index += 1) {
    ticks.push(index * step);
  }
  return ticks;
}

/**
 * Snap a 1px gridline onto pixel centres the way the Builder does: fractions
 * below .75 fall to the .5 of their own pixel row, .75 and above to the next
 * (fitted to 14 gridlines across 80-, 120- and 500-max axes, 2026-09-06).
 */
function crisp(y: number): number {
  return Math.floor(y + 0.25) + 0.5;
}

interface CartesianGeometry {
  readonly plotLeft: number;
  readonly plotRight: number;
  readonly svgWidth: number;
  readonly ticks: readonly number[];
  readonly y: (value: number) => number;
}

function measureTickLabel(text: string): number | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) {
    return undefined;
  }
  context.font = CHART_TICK_MEASURE_FONT;
  return context.measureText(text).width;
}

/**
 * Advance width of a tick label at the tick font, measured on the client the
 * way Slack does (canvas measureText, re-measured once web fonts are ready);
 * the server renders with a per-glyph estimate.
 */
function useTickLabelWidth(text: string): number {
  const [width, setWidth] = useState(text.length * CHART_TICK_GLYPH_ESTIMATE);
  useLayoutEffect(() => {
    let cancelled = false;
    const apply = (): void => {
      const measured = measureTickLabel(text);
      if (!cancelled && measured !== undefined) {
        setWidth(measured);
      }
    };
    apply();
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(apply);
    }
    return () => {
      cancelled = true;
    };
  }, [text]);
  return width;
}

function cartesianGeometry(
  svgWidth: number,
  values: readonly number[],
  plotRight: number,
): CartesianGeometry {
  let dataMin = 0;
  let dataMax = 0;
  for (const value of values) {
    dataMin = Math.min(dataMin, value);
    dataMax = Math.max(dataMax, value);
  }
  const ticks = niceTicks(dataMin, dataMax);
  const domainMin = ticks[0] ?? 0;
  const domainMax = ticks[ticks.length - 1] ?? 1;
  const range = domainMax - domainMin || 1;
  return {
    plotLeft: CHART_PLOT_GUTTER,
    plotRight,
    svgWidth,
    ticks,
    y: (value: number) =>
      CHART_PLOT_BOTTOM - ((value - domainMin) / range) * (CHART_PLOT_BOTTOM - CHART_PLOT_TOP),
  };
}

function seriesEntry(index: number): ChartSeriesStyle {
  return chartSeriesStyles[index % chartSeriesStyles.length] ?? defaultChartSeriesStyle;
}

type CartesianSeries = CartesianChartData["series"][number];
type CartesianPoint = CartesianSeries["data"][number];

function pointsInCategoryOrder(
  series: CartesianSeries,
  categories: readonly string[],
): readonly (CartesianPoint | undefined)[] {
  const pointsByLabel = new Map(series.data.map((point) => [point.label, point]));
  return categories.map((category) => pointsByLabel.get(category));
}

/**
 * Rounded-top bar path matching Slack's shape: 4px arcs on the top corners
 * only, flat bottom at the baseline.
 */
function barPath(x: number, width: number, top: number, bottom: number): string {
  const radius = Math.min(4, width / 2, Math.abs(bottom - top));
  const left = x;
  const right = x + width;
  return [
    `M${String(left + radius)} ${String(top)}`,
    `L${String(right - radius)} ${String(top)}`,
    `A${String(radius)} ${String(radius)} 0 0 1 ${String(right)} ${String(top + radius)}`,
    `L${String(right)} ${String(bottom)}`,
    `L${String(left)} ${String(bottom)}`,
    `L${String(left)} ${String(top + radius)}`,
    `A${String(radius)} ${String(radius)} 0 0 1 ${String(left + radius)} ${String(top)}`,
    "Z",
  ].join("");
}

interface XY {
  readonly x: number;
  readonly y: number;
}

/**
 * Slack's line spline, fitted exactly to the Builder's path data
 * (2026-09-06, every control point of nine series within 0.001px): cubic
 * segments whose control points sit on the chord between a point's
 * neighbours at tension 0.5, weighted by the lengths of the two adjacent
 * segments (Chart.js's splineCurve); the first and last controls collapse
 * onto their points, and the vertical tangent is zeroed at every local peak
 * or trough so the curve never overshoots a value.
 */
const CURVE_TENSION = 0.5;

function curveControls(points: readonly XY[]): readonly (readonly [before: XY, after: XY])[] {
  return points.map((point, index) => {
    const previous = points[index - 1];
    const next = points[index + 1];
    if (previous === undefined || next === undefined) {
      return [point, point];
    }
    const toPoint = Math.hypot(point.x - previous.x, point.y - previous.y);
    const fromPoint = Math.hypot(next.x - point.x, next.y - point.y);
    const total = toPoint + fromPoint;
    if (total === 0) {
      return [point, point];
    }
    const chordX = next.x - previous.x;
    const chordY = next.y - previous.y;
    const before = CURVE_TENSION * (toPoint / total);
    const after = CURVE_TENSION * (fromPoint / total);
    const extremum = (point.y - previous.y) * (next.y - point.y) < 0;
    return [
      { x: point.x - before * chordX, y: extremum ? point.y : point.y - before * chordY },
      { x: point.x + after * chordX, y: extremum ? point.y : point.y + after * chordY },
    ];
  });
}

/** Slack serialises curve coordinates to four decimals. */
function coordinate(value: number): string {
  return String(Number(value.toFixed(4)));
}

function curvePath(points: readonly XY[]): string {
  const first = points[0];
  if (first === undefined) {
    return "";
  }
  if (points.length === 1) {
    return `M${coordinate(first.x)} ${coordinate(first.y)}`;
  }
  const controls = curveControls(points);
  const parts: string[] = [`M${coordinate(first.x)} ${coordinate(first.y)}`];
  for (let index = 0; index < points.length - 1; index += 1) {
    const p1 = points[index + 1];
    const from = controls[index];
    const to = controls[index + 1];
    if (p1 === undefined || from === undefined || to === undefined) {
      continue;
    }
    const [, c1] = from;
    const [c2] = to;
    parts.push(
      `C${coordinate(c1.x)} ${coordinate(c1.y)} ${coordinate(c2.x)} ${coordinate(c2.y)} ${coordinate(
        p1.x,
      )} ${coordinate(p1.y)}`,
    );
  }
  return parts.join("");
}

interface AxisTextProps {
  readonly geometry: CartesianGeometry;
}

function CartesianAxes({ geometry }: AxisTextProps): ReactElement {
  const { plotLeft, plotRight, ticks, y } = geometry;
  return (
    <>
      {ticks.map((tick) => {
        const lineY = crisp(y(tick));
        return (
          <path
            {...stylex.props(styles.chartGridline)}
            d={`M${String(plotLeft)} ${String(lineY)}L${String(plotRight)} ${String(lineY)}`}
            fill="none"
            key={`grid-${String(tick)}`}
          />
        );
      })}
      {/* Slack strokes the x-axis domain line on top of the bottom gridline,
          doubling its 13% alpha (measured 2026-09-06). */}
      <path
        {...stylex.props(styles.chartGridline)}
        d={`M${String(plotLeft)} ${String(crisp(CHART_PLOT_BOTTOM))}L${String(plotRight)} ${String(
          crisp(CHART_PLOT_BOTTOM),
        )}`}
        data-axis-line=""
        fill="none"
      />
      {ticks.map((tick) => (
        <text
          {...stylex.props(styles.chartTickText)}
          dominantBaseline="central"
          key={`tick-${String(tick)}`}
          textAnchor="end"
          x={plotLeft - 8}
          y={y(tick)}
        >
          {tick}
        </text>
      ))}
    </>
  );
}

interface CategoryTicksProps {
  readonly categories: readonly string[];
  readonly tickX: (index: number) => number;
}

/**
 * Bar charts label band centers; line and area charts label the point
 * positions themselves (measured). Slack centres both tick sets on their
 * line (`dominant-baseline: central`), the category labels 17px under the
 * plot.
 */
function CategoryTicks({ categories, tickX }: CategoryTicksProps): ReactElement {
  return (
    <>
      {categories.map((category, index) => (
        <text
          {...stylex.props(styles.chartTickText)}
          dominantBaseline="central"
          key={`${category}-${String(index)}`}
          textAnchor="middle"
          x={tickX(index)}
          y={CHART_PLOT_BOTTOM + 17}
        >
          {category}
        </text>
      ))}
    </>
  );
}

interface CartesianChartProps {
  readonly chart: CartesianChartData;
  readonly svgWidth: number;
  readonly title: string;
}

/**
 * Bar group layout fitted to Builder measurements at 1/3/6 series: gap
 * between bars is 10% of a bar; the group's outer margin per band is
 * band × clamp(0.175 − 0.02 × series, 0.075, 0.155) (interpolation
 * inferred between observed counts).
 */
function barLayout(
  band: number,
  seriesCount: number,
): { readonly barWidth: number; readonly outer: number } {
  const outerFraction = Math.min(0.155, Math.max(0.075, 0.175 - 0.02 * seriesCount));
  const outer = band * outerFraction;
  const barWidth = (band - 2 * outer) / (1.1 * seriesCount - 0.1);
  return { barWidth, outer };
}

function CartesianChart({ chart, svgWidth, title }: CartesianChartProps): ReactElement {
  const categories = chart.axis_config.categories;
  const orderedSeries = chart.series.map((series) => ({
    points: pointsInCategoryOrder(series, categories),
    series,
  }));
  const values = orderedSeries.flatMap(({ points }) =>
    points.flatMap((point) => (point === undefined ? [] : [point.value])),
  );
  // Bars fill the SVG; line and area plots (and their gridlines) stop where
  // the last category label, centred on its point, still clears the edge.
  const lastLabelWidth = useTickLabelWidth(categories[categories.length - 1] ?? "");
  const geometry = cartesianGeometry(
    svgWidth,
    values,
    chart.type === "bar" ? svgWidth : svgWidth - CHART_LAST_LABEL_MARGIN - lastLabelWidth / 2,
  );
  const { plotLeft, plotRight, y } = geometry;

  let seriesShapes: ReactNode;
  let tickX: (index: number) => number;
  if (chart.type === "bar") {
    const band = (plotRight - plotLeft) / Math.max(1, categories.length);
    const { barWidth, outer } = barLayout(band, Math.max(1, chart.series.length));
    tickX = (index) => plotLeft + band * (index + 0.5);
    seriesShapes = orderedSeries.map(({ points, series }, seriesIndex) =>
      points.map((point, categoryIndex) => {
        if (point === undefined) {
          return null;
        }
        const x = plotLeft + categoryIndex * band + outer + seriesIndex * (1.1 * barWidth);
        return (
          <path
            {...stylex.props(seriesEntry(seriesIndex).fill)}
            d={barPath(x, barWidth, y(point.value), CHART_PLOT_BOTTOM)}
            data-category={point.label}
            data-series={series.name}
            key={`${series.name}-${String(seriesIndex)}-${point.label}-${String(categoryIndex)}`}
          />
        );
      }),
    );
  } else {
    const pointX = (index: number): number =>
      categories.length <= 1
        ? (plotLeft + plotRight) / 2
        : plotLeft + (index * (plotRight - plotLeft)) / (categories.length - 1);
    tickX = pointX;
    const curves = orderedSeries.map(({ points, series }, seriesIndex) => {
      const xy = points.flatMap((point, categoryIndex) =>
        point === undefined ? [] : [{ x: pointX(categoryIndex), y: y(point.value) }],
      );
      return {
        path: curvePath(xy),
        peak: Math.max(...xy.map((point) => -point.y)),
        series,
        seriesIndex,
        xy,
      };
    });
    // Area charts paint every fill before any stroke, and order the series by
    // their peak (highest first, ties in data order) so a taller area never
    // hides a shorter one; line charts keep the data order (measured
    // 2026-09-06).
    const layered =
      chart.type === "area"
        ? curves.toSorted((a, b) =>
            b.peak === a.peak ? a.seriesIndex - b.seriesIndex : b.peak - a.peak,
          )
        : curves;
    seriesShapes = (
      <>
        {chart.type === "area"
          ? layered.map(({ path, series, seriesIndex, xy }) => {
              if (path === "") {
                return null;
              }
              return (
                <path
                  {...stylex.props(
                    seriesEntry(seriesIndex).tint,
                    styles.chartAreaFill,
                    seriesIndex >= 6 && styles.chartAreaFallbackFill,
                  )}
                  d={`${path}${xy
                    .toReversed()
                    .map((point) => `L${coordinate(point.x)} ${String(CHART_PLOT_BOTTOM)}`)
                    .join("")}Z`}
                  data-series-area={series.name}
                  key={`area-${series.name}-${String(seriesIndex)}`}
                />
              );
            })
          : null}
        {layered.map(({ path, series, seriesIndex }) =>
          path === "" ? null : (
            <path
              {...stylex.props(seriesEntry(seriesIndex).stroke, styles.chartLinePath)}
              d={path}
              data-series={series.name}
              fill="none"
              key={`line-${series.name}-${String(seriesIndex)}`}
            />
          ),
        )}
      </>
    );
  }

  return (
    <svg
      {...stylex.props(styles.chartSvg)}
      aria-label={title}
      height={CHART_SVG_HEIGHT}
      role="img"
      width={svgWidth}
    >
      <CartesianAxes geometry={geometry} />
      {seriesShapes}
      <CategoryTicks categories={categories} tickX={tickX} />
    </svg>
  );
}

interface PieChartProps {
  readonly chart: PieChartData;
  readonly svgWidth: number;
  readonly title: string;
}

function polar(cx: number, cy: number, radius: number, angle: number): XY {
  return { x: cx + radius * Math.sin(angle), y: cy - radius * Math.cos(angle) };
}

function PieChart({ chart, svgWidth, title }: PieChartProps): ReactElement {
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
  const cx = svgWidth / 2;
  let cursor = 0;
  const slices = chart.segments.map((segment, index) => {
    const fraction = (values[index] ?? 0) / total;
    const start = cursor * 2 * Math.PI;
    cursor += fraction;
    const end = cursor * 2 * Math.PI;
    const from = polar(cx, PIE_CENTER_Y, PIE_RADIUS, start);
    const to = polar(cx, PIE_CENTER_Y, PIE_RADIUS, end);
    const largeArc = end - start > Math.PI ? 1 : 0;
    const d =
      fraction >= 1
        ? // A full circle cannot be a single arc command; draw two halves.
          `M${String(cx)} ${String(PIE_CENTER_Y - PIE_RADIUS)}A${String(PIE_RADIUS)} ${String(
            PIE_RADIUS,
          )} 0 1 1 ${String(cx)} ${String(PIE_CENTER_Y + PIE_RADIUS)}A${String(
            PIE_RADIUS,
          )} ${String(PIE_RADIUS)} 0 1 1 ${String(cx)} ${String(PIE_CENTER_Y - PIE_RADIUS)}Z`
        : `M${String(from.x)} ${String(from.y)}A${String(PIE_RADIUS)} ${String(
            PIE_RADIUS,
          )} 0 ${String(largeArc)} 1 ${String(to.x)} ${String(to.y)}L${String(cx)} ${String(
            PIE_CENTER_Y,
          )}Z`;
    return fraction <= 0 ? null : (
      <path
        {...stylex.props(seriesEntry(index).fill, styles.pieSlice)}
        d={d}
        data-segment={segment.label}
        key={`${segment.label}-${String(index)}`}
      />
    );
  });
  return (
    <svg
      {...stylex.props(styles.chartSvg)}
      aria-label={title}
      height={CHART_SVG_HEIGHT}
      role="img"
      width={svgWidth}
    >
      {slices}
    </svg>
  );
}

const CARTESIAN_CHART_TYPES = {
  area: true,
  bar: true,
  line: true,
} as const satisfies Readonly<Record<CartesianChartData["type"], true>>;

type PieSegment = PieChartData["segments"][number];

function isPieSegment(value: unknown): value is PieSegment {
  return (
    isRecord(value) &&
    typeof value["label"] === "string" &&
    typeof value["value"] === "number" &&
    Number.isFinite(value["value"])
  );
}

function isCartesianPoint(value: unknown): value is CartesianPoint {
  return (
    isRecord(value) &&
    typeof value["label"] === "string" &&
    typeof value["value"] === "number" &&
    Number.isFinite(value["value"])
  );
}

function isCartesianSeries(value: unknown): value is CartesianSeries {
  return (
    isRecord(value) &&
    typeof value["name"] === "string" &&
    Array.isArray(value["data"]) &&
    value["data"].every(isCartesianPoint)
  );
}

/**
 * Runtime payloads may carry chart shapes this renderer does not know;
 * validation no longer runs before render, so gate on the fields each chart
 * component dereferences instead of assuming every non-pie chart is
 * Cartesian.
 */
function isPieChart(value: unknown): value is PieChartData {
  return (
    isRecord(value) &&
    value["type"] === "pie" &&
    Array.isArray(value["segments"]) &&
    value["segments"].every(isPieSegment)
  );
}

function isCartesianChart(value: unknown): value is CartesianChartData {
  if (!isRecord(value)) {
    return false;
  }
  const type = value["type"];
  if (typeof type !== "string" || !Object.hasOwn(CARTESIAN_CHART_TYPES, type)) {
    return false;
  }
  const axisConfig = value["axis_config"];
  return (
    Array.isArray(value["series"]) &&
    value["series"].every(isCartesianSeries) &&
    isRecord(axisConfig) &&
    Array.isArray(axisConfig["categories"]) &&
    axisConfig["categories"].every((category) => typeof category === "string")
  );
}

export function DataVisualizationBlock({
  block,
  className,
}: BlockComponentProps<DataVisualizationBlockData>): ReactElement {
  const chart: unknown = block.chart;
  const title = typeof block.title === "string" ? block.title : fallbackLabel(block, "chart");
  const { ref, width } = useChartWidth();
  const cardWidth = Math.min(CHART_CARD_MAX_WIDTH, Math.max(CHART_CARD_MIN_WIDTH, width));
  const svgWidth = cardWidth - CHART_SVG_INSET;

  const cartesian = isCartesianChart(chart) ? chart : undefined;
  const pie = cartesian === undefined && isPieChart(chart) ? chart : undefined;

  let content: ReactNode;
  let legendLabels: readonly string[];
  if (pie !== undefined) {
    content = <PieChart chart={pie} svgWidth={svgWidth} title={title} />;
    legendLabels = pie.segments.map((segment) => segment.label);
  } else if (cartesian !== undefined) {
    content = <CartesianChart chart={cartesian} svgWidth={svgWidth} title={title} />;
    legendLabels = cartesian.series.map((series) => series.name);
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

  const xLabel = cartesian?.axis_config.x_label;
  const yLabel = cartesian?.axis_config.y_label;

  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.chartScroller)}>
        <div {...stylex.props(styles.chartCard)} ref={ref}>
          <div {...stylex.props(styles.chartContent)}>
            <h3 {...stylex.props(styles.chartTitle)}>{title}</h3>
            <div {...stylex.props(styles.chartPlotArea)}>
              <div {...stylex.props(styles.chartCanvas)}>
                {content}
                {yLabel === undefined ? null : (
                  <div {...stylex.props(styles.chartYAxisLabel)}>
                    <span {...stylex.props(styles.chartYAxisLabelText)}>{yLabel}</span>
                  </div>
                )}
              </div>
              {/* Cartesian charts always reserve the 8px label strip, even
                  with no x_label (measured). */}
              {cartesian === undefined ? null : (
                <div {...stylex.props(styles.chartXAxisLabel)}>{xLabel}</div>
              )}
              {legendLabels.length === 0 ? null : (
                <div
                  {...stylex.props(
                    styles.chartLegend,
                    cartesian !== undefined && styles.chartLegendCartesian,
                  )}
                >
                  {legendLabels.map((label, index) => (
                    <span
                      {...stylex.props(styles.chartLegendItem)}
                      key={`${label}-${String(index)}`}
                    >
                      <span
                        {...stylex.props(styles.chartLegendSwatch, seriesEntry(index).swatch)}
                        aria-hidden="true"
                      />
                      {label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}
