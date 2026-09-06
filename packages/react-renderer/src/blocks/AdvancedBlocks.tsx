import * as stylex from "@stylexjs/stylex";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { assertNever } from "../assert-never.js";
import { ButtonElement, ImageElement } from "../elements/Elements.js";
import { ActionMenu, useDismissOnOutsidePress } from "../elements/Menu.js";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckFilledIcon,
  CircleCheckIcon,
  CircleIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  ExpandIcon,
  getSlackIconComponent,
  ImageIcon,
  InfoIcon,
  LoaderCircleIcon,
  SearchIcon,
  SlackMarkIcon,
  TriangleAlertIcon,
  XIcon,
} from "../icons.js";
import {
  blockIdentifier,
  blockKeys,
  fallbackLabel,
  imageAccessibleName,
  isRecord,
} from "../runtime.js";
import { safeHref } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import { RichText } from "../text/RichText.js";
import { Text } from "../text/Text.js";
import type {
  AlertBlockData,
  BlockComponentProps,
  CardBlockData,
  CarouselBlockData,
  DataTableBlockData,
  PlanBlockData,
  TableBlockData,
  TableCellData,
  TaskCardBlockData,
} from "../types.js";
import { Frame } from "./BasicBlocks.js";

function UnhandledNestedBlock({
  category,
  value,
}: {
  readonly category: string;
  readonly value: unknown;
}): ReactElement {
  const imageName = imageAccessibleName(value);
  return (
    <div
      {...stylex.props(styles.unhandled)}
      aria-label={imageName}
      data-unhandled-block
      role={imageName === undefined ? undefined : "img"}
    >
      {imageName ?? fallbackLabel(value, category)}
    </div>
  );
}

/**
 * Cells are untrusted runtime payloads: only primitives are legal React
 * children, so an object in `text`/`value` must degrade to the visible
 * fallback instead of crashing the tree.
 */
function primitiveCellText(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" || typeof value === "boolean" ? String(value) : undefined;
}

function renderTableCellContent(cell: TableCellData, path: string): ReactNode {
  const runtimeCell: unknown = cell;
  if (!isRecord(runtimeCell)) {
    return fallbackLabel(cell, "table cell");
  }
  switch (cell.type) {
    case "rich_text":
      return <RichText block={cell} path={path} />;
    case "raw_number":
      return (
        primitiveCellText(cell.text) ??
        primitiveCellText(cell.value) ??
        fallbackLabel(cell, "table cell")
      );
    case "raw_text":
      return primitiveCellText(cell.text) ?? fallbackLabel(cell, "table cell");
    default:
      return fallbackLabel(cell, "table cell");
  }
}

export interface TableCellProps {
  readonly align?: "center" | "left" | "right" | undefined;
  readonly cell: TableCellData;
  readonly className?: string | undefined;
  readonly firstColumn?: boolean | undefined;
  readonly header?: boolean | undefined;
  readonly lastColumn?: boolean | undefined;
  readonly lastRow?: boolean | undefined;
  readonly path?: string | undefined;
  readonly scope?: "col" | "row" | undefined;
  readonly wrapped?: boolean | undefined;
}

export function TableCell({
  align = "left",
  cell,
  className,
  firstColumn = false,
  header = false,
  lastColumn = false,
  lastRow = false,
  path = "cell",
  scope = "col",
  wrapped = false,
}: TableCellProps): ReactElement {
  const sx = stylex.props(
    styles.tableCell,
    header && styles.tableHeader,
    firstColumn && styles.tableCellFirstColumn,
    header && firstColumn && styles.tableCornerTopStart,
    header && lastColumn && styles.tableCornerTopEnd,
    lastRow && firstColumn && styles.tableCornerBottomStart,
    lastRow && lastColumn && styles.tableCornerBottomEnd,
    wrapped && styles.tableCellWrapped,
  );
  const content = renderTableCellContent(cell, path);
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

function isTableRow(value: unknown): value is readonly TableCellData[] {
  return Array.isArray(value);
}

export function TableBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<TableBlockData>): ReactElement {
  const rows = Array.isArray(block.rows) ? block.rows.filter(isTableRow) : [];
  const columnSettings = block.column_settings;
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.tableScroller)}>
        <table {...stylex.props(styles.table)}>
          <thead>
            <tr>
              {(rows[0] ?? []).map((cell, index, headerRow) => (
                <TableCell
                  align={columnSettings?.[index]?.align}
                  cell={cell}
                  firstColumn={index === 0}
                  header
                  key={`header-${String(index)}`}
                  lastColumn={index === headerRow.length - 1}
                  lastRow={rows.length === 1}
                  path={`${path}.rows[0][${String(index)}]`}
                  wrapped={columnSettings?.[index]?.is_wrapped}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((row, rowIndex) => (
              <tr key={`row-${String(rowIndex + 1)}`}>
                {row.map((cell, cellIndex) => (
                  <TableCell
                    align={columnSettings?.[cellIndex]?.align}
                    cell={cell}
                    firstColumn={cellIndex === 0}
                    key={`cell-${String(cellIndex)}`}
                    lastColumn={cellIndex === row.length - 1}
                    lastRow={rowIndex === rows.length - 2}
                    path={`${path}.rows[${String(rowIndex + 1)}][${String(cellIndex)}]`}
                    wrapped={columnSettings?.[cellIndex]?.is_wrapped}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/**
 * Plain-text projection of a cell for the client-side filter. Cells are
 * untrusted runtime payloads: every branch must return a real string or
 * the filter's `.toLowerCase()` throws on the first keystroke.
 */
function cellFilterText(cell: TableCellData): string {
  const runtimeCell: unknown = cell;
  if (!isRecord(runtimeCell)) {
    return "";
  }
  if (cell.type === "raw_text") {
    const text = runtimeCell["text"];
    return typeof text === "string" ? text : "";
  }
  if (cell.type === "raw_number") {
    const text = runtimeCell["text"];
    if (typeof text === "string") {
      return text;
    }
    const value = runtimeCell["value"];
    return typeof value === "number" || typeof value === "string" ? String(value) : "";
  }
  if (cell.type === "rich_text") {
    // JSON.stringify returns undefined for undefined input — guard it.
    const serialized = JSON.stringify(runtimeCell["elements"]);
    return typeof serialized === "string" ? serialized : "";
  }
  return "";
}

type SortDirection = "ascending" | "descending";

interface TableSort {
  readonly column: number;
  readonly direction: SortDirection;
}

/** Numbers sort by `value`; everything else by its visible text. */
function cellSortKey(cell: TableCellData): number | string {
  const runtimeCell: unknown = cell;
  if (isRecord(runtimeCell) && runtimeCell["type"] === "raw_number") {
    const value = runtimeCell["value"];
    if (typeof value === "number") {
      return value;
    }
    const parsed = Number(runtimeCell["text"]);
    return Number.isFinite(parsed) ? parsed : cellFilterText(cell);
  }
  return cellFilterText(cell);
}

function compareCells(left: TableCellData, right: TableCellData): number {
  const a = cellSortKey(left);
  const b = cellSortKey(right);
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function sortRows(
  rows: readonly (readonly TableCellData[])[],
  sort: TableSort | undefined,
): readonly (readonly TableCellData[])[] {
  if (sort === undefined) {
    return rows;
  }
  const empty: TableCellData = { type: "raw_text", text: "" };
  const sorted = rows
    .map((row, index) => ({ index, row }))
    .toSorted((left, right) => {
      const order = compareCells(left.row[sort.column] ?? empty, right.row[sort.column] ?? empty);
      return (sort.direction === "ascending" ? order : -order) || left.index - right.index;
    });
  return sorted.map((entry) => entry.row);
}

/** The visible text of a cell with the filter's matches highlighted. */
function highlightMatches(text: string, needle: string): ReactNode {
  if (needle === "") {
    return text;
  }
  const lower = text.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let found = lower.indexOf(needle, cursor);
  while (found !== -1) {
    if (found > cursor) {
      parts.push(text.slice(cursor, found));
    }
    parts.push(
      <mark {...stylex.props(styles.dataTableHighlight)} key={`match-${String(found)}`}>
        {text.slice(found, found + needle.length)}
      </mark>,
    );
    cursor = found + needle.length;
    found = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

function renderFilteredCell(cell: TableCellData, path: string, needle: string): ReactNode {
  const runtimeCell: unknown = cell;
  if (
    needle !== "" &&
    isRecord(runtimeCell) &&
    (runtimeCell["type"] === "raw_text" || runtimeCell["type"] === "raw_number")
  ) {
    return highlightMatches(cellFilterText(cell), needle);
  }
  return renderTableCellContent(cell, path);
}

/** Tab-separated rows for "Copy table"; comma-separated for "Download table". */
function serialiseRows(rows: readonly (readonly TableCellData[])[], separator: string): string {
  const escape = (text: string): string =>
    separator === "," && /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  return rows
    .map((row) => row.map((cell) => escape(cellFilterText(cell))).join(separator))
    .join("\n");
}

function downloadText(fileName: string, text: string): void {
  if (typeof document === "undefined") {
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

interface TableFilterFieldProps {
  readonly caption: string | undefined;
  readonly fill?: boolean | undefined;
  readonly onChange: (value: string) => void;
  readonly onClose?: (() => void) | undefined;
  readonly value: string;
}

/**
 * Slack's c-filter_input (measured 2026-09-06): a 28px field (radius 8,
 * control border, 4px insets) holding a 20px search glyph, a 13px input and,
 * once there is text, an underlined 13px "Clear" link; focused, it wears the
 * link-blue ring. In the header bar it is 256px wide; the full-screen view
 * stretches it.
 */
function TableFilterField({
  caption,
  fill = false,
  onChange,
  onClose,
  value,
}: TableFilterFieldProps): ReactElement {
  return (
    <span {...stylex.props(styles.dataTableFilter, fill && styles.dataTableFilterFill)}>
      <span {...stylex.props(styles.dataTableFilterIcon)} aria-hidden="true">
        <SearchIcon size={14} />
      </span>
      <input
        {...stylex.props(styles.dataTableFilterInput)}
        aria-label={caption === undefined ? "Filter table" : `Filter ${caption}`}
        autoFocus={onClose !== undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && onClose !== undefined) {
            event.preventDefault();
            onClose();
          }
        }}
        placeholder="Filter table…"
        type="text"
        value={value}
      />
      {value === "" ? null : (
        <button
          {...stylex.props(styles.dataTableFilterClear)}
          onClick={() => {
            onChange("");
          }}
          type="button"
        >
          Clear
        </button>
      )}
    </span>
  );
}

interface SortableHeaderProps {
  readonly cell: TableCellData;
  readonly column: number;
  readonly menuOpen: boolean;
  readonly onOpenMenu: (column: number | undefined) => void;
  readonly onSort: (sort: TableSort) => void;
  readonly path: string;
  readonly sort: TableSort | undefined;
}

/**
 * A column header (measured 2026-09-06): a 28px button (`padding: 0 12px`,
 * 4px gap) that shows a 16px arrow once the column is sorted and opens the
 * 200px "Sort" menu — Ascending / Descending with arrow glyphs — flush under
 * itself.
 */
function SortableHeader({
  cell,
  column,
  menuOpen,
  onOpenMenu,
  onSort,
  path,
  sort,
}: SortableHeaderProps): ReactElement {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback((): void => {
    onOpenMenu(undefined);
  }, [onOpenMenu]);
  useDismissOnOutsidePress(menuOpen, wrapRef, close);
  const direction = sort?.column === column ? sort.direction : undefined;
  return (
    <span {...stylex.props(styles.dataTableSortWrap)} ref={wrapRef}>
      <button
        {...stylex.props(styles.dataTableSortButton)}
        aria-controls={menuOpen ? menuId : undefined}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => {
          onOpenMenu(menuOpen ? undefined : column);
        }}
        ref={buttonRef}
        type="button"
      >
        <span {...stylex.props(styles.dataTableSortLabel)}>
          {renderTableCellContent(cell, path)}
        </span>
        {direction === undefined ? null : (
          <span {...stylex.props(styles.dataTableSortArrow)} aria-hidden="true">
            {direction === "ascending" ? <ArrowUpIcon size={16} /> : <ArrowDownIcon size={16} />}
          </span>
        )}
      </button>
      {menuOpen ? (
        <ActionMenu
          flush
          header="Sort"
          id={menuId}
          items={[
            { icon: <ArrowUpIcon size={16} />, label: "Ascending", value: "ascending" },
            { icon: <ArrowDownIcon size={16} />, label: "Descending", value: "descending" },
          ]}
          label="Sort"
          onClose={() => {
            close();
            buttonRef.current?.focus();
          }}
          onPick={(item) => {
            close();
            buttonRef.current?.focus();
            onSort({
              column,
              direction: item.value === "ascending" ? "ascending" : "descending",
            });
          }}
          width="narrow"
        />
      ) : null}
    </span>
  );
}

interface DataTableModel {
  readonly caption: string | undefined;
  readonly headerRow: readonly TableCellData[];
  readonly pageSize: number;
  readonly path: string;
  readonly rowHeaderColumnIndex: number;
  readonly rows: readonly (readonly TableCellData[])[];
}

function dataTableModel(block: DataTableBlockData, path: string): DataTableModel {
  const requestedPageSize = block.page_size ?? 5;
  const pageSize =
    Number.isFinite(requestedPageSize) && requestedPageSize > 0
      ? Math.max(1, Math.trunc(requestedPageSize))
      : 5;
  const rows = Array.isArray(block.rows) ? block.rows.filter(isTableRow) : [];
  return {
    caption: typeof block.caption === "string" ? block.caption : undefined,
    headerRow: rows[0] ?? [],
    pageSize,
    path,
    rowHeaderColumnIndex: block.row_header_column_index ?? 0,
    rows: rows.slice(1),
  };
}

interface TableGridProps {
  /** Blank 48px rows appended after the data rows. */
  readonly fillerRows?: number | undefined;
  readonly fullscreen?: boolean | undefined;
  readonly model: DataTableModel;
  readonly needle: string;
  readonly onSort: (sort: TableSort) => void;
  readonly rows: readonly (readonly TableCellData[])[];
  readonly sort: TableSort | undefined;
  /** Source row indices (1-based, for element paths) of `rows`. */
  readonly sourceIndices: readonly number[];
}

function TableGrid({
  fillerRows = 0,
  fullscreen = false,
  model,
  needle,
  onSort,
  rows,
  sort,
  sourceIndices,
}: TableGridProps): ReactElement {
  const [sortMenuColumn, setSortMenuColumn] = useState<number | undefined>(undefined);
  const lastVisibleIndex = rows.length - 1;
  return (
    <table {...stylex.props(styles.dataTableTable)}>
      {model.caption === undefined ? null : (
        <caption {...stylex.props(styles.visuallyHidden)}>{model.caption}</caption>
      )}
      <thead>
        <tr>
          {model.headerRow.map((cell, index) => (
            <th
              {...stylex.props(
                styles.dataTableTh,
                fullscreen && styles.dataTableThFullscreen,
                fullscreen && index === 0 && styles.dataTableThFullscreenFirst,
                fullscreen &&
                  index === model.headerRow.length - 1 &&
                  styles.dataTableThFullscreenLast,
              )}
              aria-sort={sort?.column === index ? sort.direction : undefined}
              key={`header-${String(index)}`}
              scope="col"
            >
              <SortableHeader
                cell={cell}
                column={index}
                menuOpen={sortMenuColumn === index}
                onOpenMenu={setSortMenuColumn}
                onSort={onSort}
                path={`${model.path}.rows[0][${String(index)}]`}
                sort={sort}
              />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => {
          const sourceIndex = sourceIndices[rowIndex] ?? rowIndex + 1;
          const lastColumnIndex = row.length - 1;
          return (
            <tr key={`row-${String(sourceIndex)}`}>
              {row.map((cell, cellIndex) => {
                const cellSx = stylex.props(
                  styles.dataTableTd,
                  rowIndex === 0 && !fullscreen && styles.dataTableTdFirstRow,
                  rowIndex === lastVisibleIndex && styles.dataTableTdLastRow,
                  rowIndex > 0 && fullscreen && styles.dataTableTdDivided,
                  // Virtualised rows grow by their borders: 49px under a
                  // divider, 50px when the bottom border joins it.
                  fullscreen &&
                    rowIndex > 0 &&
                    (rowIndex === lastVisibleIndex
                      ? styles.dataTableTdTall
                      : styles.dataTableTdDividedTall),
                  fullscreen &&
                    rowIndex === 0 &&
                    rowIndex === lastVisibleIndex &&
                    styles.dataTableTdDividedTall,
                  cellIndex === 0 && styles.dataTableTdFirstColumn,
                  cellIndex === lastColumnIndex && styles.dataTableTdLastColumn,
                  rowIndex === 0 &&
                    cellIndex === 0 &&
                    !fullscreen &&
                    styles.dataTableRadiusTopStart,
                  rowIndex === 0 &&
                    cellIndex === lastColumnIndex &&
                    !fullscreen &&
                    styles.dataTableRadiusTopEnd,
                  rowIndex === lastVisibleIndex &&
                    cellIndex === 0 &&
                    styles.dataTableRadiusBottomStart,
                  rowIndex === lastVisibleIndex &&
                    cellIndex === lastColumnIndex &&
                    styles.dataTableRadiusBottomEnd,
                );
                const content = renderFilteredCell(
                  cell,
                  `${model.path}.rows[${String(sourceIndex)}][${String(cellIndex)}]`,
                  needle,
                );
                return cellIndex === model.rowHeaderColumnIndex ? (
                  <th {...cellSx} key={`cell-${String(cellIndex)}`} scope="row">
                    {content}
                  </th>
                ) : (
                  <td {...cellSx} key={`cell-${String(cellIndex)}`}>
                    {content}
                  </td>
                );
              })}
            </tr>
          );
        })}
        {Array.from({ length: Math.max(0, fillerRows) }, (_, index) => (
          <tr aria-hidden="true" key={`filler-${String(index)}`}>
            <td {...stylex.props(styles.dataTableTdFiller)} colSpan={model.headerRow.length} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rows after the filter and sort, paired with their source indices. */
function visibleRows(
  model: DataTableModel,
  needle: string,
  sort: TableSort | undefined,
): {
  readonly rows: readonly (readonly TableCellData[])[];
  readonly sourceIndices: readonly number[];
} {
  const indexed = model.rows
    .map((row, index) => ({ index: index + 1, row }))
    .filter(
      ({ row }) =>
        needle === "" || row.some((cell) => cellFilterText(cell).toLowerCase().includes(needle)),
    );
  const order = sortRows(
    indexed.map((entry) => entry.row),
    sort,
  );
  // sortRows keeps ties stable, so the sorted rows map back by identity.
  const sourceIndices = order.map((row) => indexed.find((entry) => entry.row === row)?.index ?? 0);
  return { rows: order, sourceIndices };
}

interface DataTableDialogProps {
  readonly filter: string;
  readonly model: DataTableModel;
  readonly onClose: () => void;
  readonly onFilter: (value: string) => void;
  readonly onSort: (sort: TableSort) => void;
  readonly sort: TableSort | undefined;
}

/**
 * The "View <caption>" dialog (measured 2026-09-06): a card inset 28px from
 * every viewport edge (at most 1280px wide, centred) with a 70px title bar
 * (20/28 padding, 22px/900 caption, 36px close button 20px from the end),
 * the filter field stretched across a 36px row, and every row of the table —
 * 50px header row, 48px body rows with hairline dividers — without paging.
 */
function DataTableDialog({
  filter,
  model,
  onClose,
  onFilter,
  onSort,
  sort,
}: DataTableDialogProps): ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);
  const needle = filter.trim().toLowerCase();
  const { rows, sourceIndices } = visibleRows(model, needle, sort);
  return (
    <div
      {...stylex.props(styles.dialogScrim)}
      data-dialog-scrim
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        {...stylex.props(styles.dialog, styles.dataTableDialog)}
        aria-labelledby={titleId}
        aria-modal="true"
        data-dialog="data-table"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div {...stylex.props(styles.dataTableDialogHeader)}>
          <h1 {...stylex.props(styles.dialogTitle)} id={titleId}>
            {model.caption ?? ""}
          </h1>
          <button
            {...stylex.props(styles.dialogClose, styles.dataTableDialogClose)}
            aria-label="Close"
            onClick={onClose}
            type="button"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div {...stylex.props(styles.dataTableDialogBody)}>
          <div {...stylex.props(styles.dataTableDialogFilter)}>
            <TableFilterField caption={model.caption} fill onChange={onFilter} value={filter} />
          </div>
          <div {...stylex.props(styles.dataTableDialogGrid)}>
            <TableGrid
              fullscreen
              model={model}
              needle={needle}
              onSort={onSort}
              rows={rows}
              sort={sort}
              sourceIndices={sourceIndices}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DataTableBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<DataTableBlockData>): ReactElement {
  const model = dataTableModel(block, path);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<TableSort | undefined>(undefined);
  const [moreOpen, setMoreOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const moreWrapRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreMenuId = useId();
  const closeMore = useCallback((): void => {
    setMoreOpen(false);
  }, []);
  useDismissOnOutsidePress(moreOpen, moreWrapRef, closeMore);

  const { caption, pageSize } = model;
  const needle = filter.trim().toLowerCase();
  const { rows: dataRows, sourceIndices } = visibleRows(model, needle, sort);
  // The footer exists whenever the unfiltered table needs paging; filtering
  // down to one page hides the pager but keeps the footer's 32px.
  const paginated = model.rows.length > pageSize;
  const pageCount = Math.max(1, Math.ceil(dataRows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = dataRows.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const pageSourceIndices = sourceIndices.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const allRows = [model.headerRow, ...model.rows];
  const changeFilter = (value: string): void => {
    setFilter(value);
    setPage(0);
  };

  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.dataTable)}>
        <div {...stylex.props(styles.dataTableHeaderBar)}>
          <span {...stylex.props(styles.dataTableTitle)}>{caption}</span>
          {/* The search button turns into the 256px filter field in place. */}
          {filterOpen ? (
            <TableFilterField
              caption={caption}
              onChange={changeFilter}
              onClose={() => {
                setFilterOpen(false);
              }}
              value={filter}
            />
          ) : (
            <button
              {...stylex.props(styles.dataTableIconButton)}
              aria-expanded={false}
              aria-label="Search table"
              onClick={() => {
                setFilterOpen(true);
              }}
              type="button"
            >
              <SearchIcon size={16} />
            </button>
          )}
          <button
            {...stylex.props(styles.dataTableIconButton)}
            aria-label={caption === undefined ? "Expand table" : `View ${caption}`}
            onClick={() => {
              setExpanded(true);
            }}
            type="button"
          >
            <ExpandIcon size={16} />
          </button>
          <span {...stylex.props(styles.dataTableMoreWrap)} ref={moreWrapRef}>
            <button
              {...stylex.props(styles.dataTableIconButton)}
              aria-controls={moreOpen ? moreMenuId : undefined}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              aria-label="More actions"
              onClick={() => {
                setMoreOpen((open) => !open);
              }}
              ref={moreButtonRef}
              type="button"
            >
              <EllipsisVerticalIcon size={16} />
            </button>
            {moreOpen ? (
              <ActionMenu
                flush
                id={moreMenuId}
                items={[
                  { icon: <CopyIcon size={16} />, label: "Copy table", value: "copy" },
                  { icon: <DownloadIcon size={16} />, label: "Download table", value: "download" },
                ]}
                label="More actions"
                onClose={() => {
                  closeMore();
                  moreButtonRef.current?.focus();
                }}
                onPick={(item) => {
                  closeMore();
                  moreButtonRef.current?.focus();
                  if (item.value === "copy") {
                    void navigator.clipboard?.writeText(serialiseRows(allRows, "\t"));
                  } else {
                    downloadText(`${caption ?? "table"}.csv`, serialiseRows(allRows, ","));
                  }
                }}
                width="wide"
              />
            ) : null}
          </span>
        </div>
        <div {...stylex.props(styles.dataTableBand, !paginated && styles.dataTableBandUnpaginated)}>
          <TableGrid
            // The band keeps a full page's height whatever the current page
            // or filter leaves showing: blank rows stand in for missing ones.
            fillerRows={Math.min(model.rows.length, pageSize) - pageRows.length}
            model={model}
            needle={needle}
            onSort={setSort}
            rows={pageRows}
            sort={sort}
            sourceIndices={pageSourceIndices}
          />
          {paginated ? (
            <div
              {...stylex.props(
                styles.dataTablePagination,
                pageCount <= 1 && styles.dataTablePaginationHidden,
              )}
            >
              <button
                {...stylex.props(styles.dataTablePageChevron)}
                aria-label="Previous page"
                disabled={safePage === 0}
                onClick={() => {
                  setPage((current) => Math.max(0, current - 1));
                }}
                type="button"
              >
                <ChevronLeftIcon size={18} />
              </button>
              {Array.from({ length: pageCount }, (_, pageIndex) => (
                <button
                  {...stylex.props(
                    styles.dataTablePageButton,
                    pageIndex === safePage && styles.dataTablePageButtonActive,
                  )}
                  aria-current={pageIndex === safePage ? "page" : undefined}
                  aria-label={String(pageIndex + 1)}
                  key={`page-${String(pageIndex)}`}
                  onClick={() => {
                    setPage(pageIndex);
                  }}
                  type="button"
                >
                  {pageIndex + 1}
                </button>
              ))}
              <button
                {...stylex.props(styles.dataTablePageChevron, styles.dataTablePageChevronNext)}
                aria-label="Next page"
                disabled={safePage === pageCount - 1}
                onClick={() => {
                  setPage((current) => Math.min(pageCount - 1, current + 1));
                }}
                type="button"
              >
                <ChevronRightIcon size={18} />
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {expanded ? (
        <DataTableDialog
          filter={filter}
          model={model}
          onClose={() => {
            setExpanded(false);
          }}
          onFilter={changeFilter}
          onSort={setSort}
          sort={sort}
        />
      ) : null}
    </Frame>
  );
}

/**
 * Card slack_icon glyphs reference Slack's internal icon set by name. Known
 * names map onto vendored glyphs (the Builder renders "rocket" at 20×20px of
 * ink → 24px box); unknown names keep a generic placeholder glyph.
 */
function CardSlackIcon({ name }: { readonly name: unknown }): ReactElement {
  const Icon = getSlackIconComponent(name);
  return (
    <span
      {...stylex.props(styles.cardIconSlot)}
      aria-hidden="true"
      data-slack-icon={typeof name === "string" ? name : "unknown"}
    >
      {Icon === undefined ? <ImageIcon size={24} /> : <Icon size={24} />}
    </span>
  );
}

interface CardProps {
  readonly block: CardBlockData;
  readonly inCarousel?: boolean;
}

/** Card chrome shared by standalone card blocks and carousel entries. */
function Card({ block, inCarousel = false }: CardProps): ReactElement {
  const actions = Array.isArray(block.actions) ? block.actions : undefined;
  const hasIcon = block.icon !== undefined || block.slack_icon !== undefined;
  return (
    <div {...stylex.props(styles.card, inCarousel ? styles.carouselCard : styles.cardStandalone)}>
      {block.hero_image === undefined ? null : (
        <ImageElement element={block.hero_image} variant="cardHero" />
      )}
      <div {...stylex.props(styles.cardContent)}>
        {!hasIcon && block.title === undefined && block.subtitle === undefined ? null : (
          <div {...stylex.props(styles.cardHeading)}>
            {block.icon === undefined ? (
              block.slack_icon === undefined ? null : (
                <CardSlackIcon
                  name={isRecord(block.slack_icon) ? block.slack_icon["name"] : undefined}
                />
              )
            ) : (
              <ImageElement element={block.icon} variant="cardIcon" />
            )}
            <div>
              {block.title === undefined ? null : (
                <Text className={stylex.props(styles.cardTitle).className} text={block.title} />
              )}
              {block.subtitle === undefined ? null : (
                <Text
                  className={stylex.props(styles.cardSubtitle).className}
                  text={block.subtitle}
                />
              )}
            </div>
          </div>
        )}
        {block.body === undefined ? null : <Text text={block.body} />}
        {block.subtext === undefined ? null : (
          <Text className={stylex.props(styles.cardSubtext).className} text={block.subtext} />
        )}
        {actions === undefined ? null : (
          <div {...stylex.props(styles.cardActions)}>
            {actions.map((action, index) => (
              <ButtonElement
                blockId={blockIdentifier(block)}
                compact
                element={action}
                key={`${
                  isRecord(action) && typeof action["action_id"] === "string"
                    ? action["action_id"]
                    : "button"
                }-${String(index)}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CardBlock({ block, className }: BlockComponentProps<CardBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <Card block={block} />
    </Frame>
  );
}

function isCardBlockData(value: unknown): value is CardBlockData {
  return isRecord(value) && value["type"] === "card";
}

/**
 * Card 340px + 16px rail gap; pagers advance one full card (the Builder's
 * "Scroll right" moves the rail exactly 356px, measured 2026-09-06).
 */
const CAROUSEL_SCROLL_STEP = 356;

/**
 * Scroll rail with the Builder's floating circular pagers. The pagers only
 * exist after hydration (SSR cannot know overflow), and each side appears
 * only when there is content to scroll toward, matching Slack.
 */
function CarouselScroller({ children }: { readonly children: ReactNode }): ReactElement {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  useEffect(() => {
    const node = scrollerRef.current;
    if (node === null) {
      return undefined;
    }
    const update = (): void => {
      setCanScrollPrev(node.scrollLeft > 0);
      setCanScrollNext(node.scrollLeft + node.clientWidth < node.scrollWidth - 1);
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return (): void => {
      node.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const scrollByCard = (direction: 1 | -1): void => {
    scrollerRef.current?.scrollBy({ behavior: "smooth", left: direction * CAROUSEL_SCROLL_STEP });
  };
  return (
    <div {...stylex.props(styles.carouselFrame)}>
      {canScrollPrev ? (
        <button
          {...stylex.props(styles.carouselNav, styles.carouselNavPrev)}
          aria-label="Scroll left"
          onClick={() => {
            scrollByCard(-1);
          }}
          type="button"
        >
          <ChevronLeftIcon size={20} />
        </button>
      ) : null}
      <div {...stylex.props(styles.carousel)} ref={scrollerRef}>
        {children}
      </div>
      {canScrollNext ? (
        <button
          {...stylex.props(styles.carouselNav, styles.carouselNavNext)}
          aria-label="Scroll right"
          onClick={() => {
            scrollByCard(1);
          }}
          type="button"
        >
          <ChevronRightIcon size={20} />
        </button>
      ) : null}
    </div>
  );
}

export function CarouselBlock({
  block,
  className,
}: BlockComponentProps<CarouselBlockData>): ReactElement {
  const elements: unknown = block.elements;
  const keys = Array.isArray(elements) ? blockKeys(elements) : [];
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <CarouselScroller>
        {Array.isArray(elements)
          ? elements.map((card, index) =>
              isCardBlockData(card) ? (
                <Card block={card} inCarousel key={keys[index]} />
              ) : (
                <UnhandledNestedBlock category="carousel card" key={keys[index]} value={card} />
              ),
            )
          : null}
      </CarouselScroller>
    </Frame>
  );
}

export function AlertBlock({
  block,
  className,
}: BlockComponentProps<AlertBlockData>): ReactElement {
  const level = block.level ?? "default";
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div
        {...stylex.props(
          styles.alert,
          level === "info" && styles.alertInfo,
          level === "warning" && styles.alertWarning,
          level === "error" && styles.alertError,
          level === "success" && styles.alertSuccess,
        )}
      >
        {/* Builder golden: 20px level glyphs (18px ink); warning and error
            share the triangle, and the default level shows the Slack mark
            (a hair smaller — its ink fills the whole box). */}
        <span
          {...stylex.props(
            styles.iconSlot,
            styles.alertIcon,
            level === "info" && styles.alertIconInfo,
            level === "warning" && styles.alertIconWarning,
            level === "error" && styles.alertIconError,
            level === "success" && styles.alertIconSuccess,
          )}
          aria-hidden="true"
        >
          {level === "warning" || level === "error" ? (
            <TriangleAlertIcon size={20} />
          ) : level === "success" ? (
            <CircleCheckIcon size={20} />
          ) : level === "info" ? (
            <InfoIcon size={20} />
          ) : (
            <SlackMarkIcon size={20} />
          )}
        </span>
        <Text text={block.text} />
      </div>
    </Frame>
  );
}

type TaskStatus = "complete" | "error" | "in_progress" | "pending" | "unknown";

function taskStatus(value: unknown): TaskStatus {
  switch (value) {
    case "complete":
    case "error":
    case "in_progress":
    case "pending":
      return value;
    default:
      return "unknown";
  }
}

/** Slack's 12px status glyph in the toggle bar: spinner, check, or a ring. */
function TaskStatusGlyph({ status }: { readonly status: TaskStatus }): ReactElement {
  switch (status) {
    case "complete":
      return (
        <span
          {...stylex.props(styles.toggleBarIcon, styles.toggleBarIconComplete)}
          aria-hidden="true"
        >
          <CircleCheckFilledIcon size={12} />
        </span>
      );
    case "error":
      return (
        <span
          {...stylex.props(styles.toggleBarIcon, styles.toggleBarIconComplete)}
          aria-hidden="true"
        >
          <CircleAlertIcon size={13} />
        </span>
      );
    case "in_progress":
      return (
        <span
          {...stylex.props(styles.toggleBarIcon, styles.toggleBarIconSpinner)}
          aria-hidden="true"
        >
          <LoaderCircleIcon size={12} />
        </span>
      );
    case "pending":
    case "unknown":
      return (
        <span {...stylex.props(styles.toggleBarIcon)} aria-hidden="true">
          <CircleIcon size={12} />
        </span>
      );
    default:
      return assertNever(status);
  }
}

interface ToggleBarProps {
  readonly children?: ReactNode;
  readonly status: TaskStatus;
  readonly title: string;
}

/**
 * Slack's agent "toggle bar" (measured 2026-09-05/06): a 22.5px button with
 * a 12px status glyph, a 13px tertiary-tone title, and a 13px caret when
 * there is content to reveal — pointing right while collapsed (the default,
 * as in the Builder) and down once expanded. The content follows the bar at
 * 13px/19.07 in the tertiary tone.
 */
function ToggleBar({ children, status, title }: ToggleBarProps): ReactElement {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const bar = (
    <>
      <TaskStatusGlyph status={status} />
      <span {...stylex.props(styles.toggleBarTitle)}>
        <span {...stylex.props(styles.toggleBarTitleText)}>{title}</span>
        {children === undefined ? null : (
          <span {...stylex.props(styles.toggleBarCaret)} aria-hidden="true" data-toggle-bar-caret>
            {open ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
          </span>
        )}
      </span>
    </>
  );
  if (children === undefined) {
    return <div {...stylex.props(styles.toggleBar, styles.toggleBarStatic)}>{bar}</div>;
  }
  return (
    <div {...stylex.props(styles.toggleBarHost)}>
      <button
        {...stylex.props(styles.toggleBar, styles.toggleBarButton)}
        aria-controls={open ? contentId : undefined}
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
        }}
        type="button"
      >
        {bar}
      </button>
      {/* Collapsed content stays in the tree (hidden) so links and images keep
          their sanitised attributes for hosts that inspect the markup. */}
      <div {...stylex.props(styles.toggleBarContent)} hidden={!open} id={contentId}>
        {children}
      </div>
    </div>
  );
}

function TaskSources({ sources }: { readonly sources: readonly unknown[] }): ReactElement {
  return (
    <div {...stylex.props(styles.taskSources)}>
      {sources.map((source, index) => {
        if (!isRecord(source)) {
          return (
            <span {...stylex.props(styles.unhandled)} key={`unknown-${String(index)}`}>
              {fallbackLabel(source, "task source")}
            </span>
          );
        }
        const href = safeHref(typeof source["url"] === "string" ? source["url"] : undefined);
        const text =
          typeof source["text"] === "string"
            ? source["text"]
            : fallbackLabel(source, "task source");
        const key = typeof source["url"] === "string" ? source["url"] : `source-${String(index)}`;
        const reactKey = `${key}-${String(index)}`;
        return href === undefined ? (
          <span key={reactKey}>{text}</span>
        ) : (
          <a {...stylex.props(styles.link)} href={href} key={reactKey} rel="noreferrer">
            {text}
          </a>
        );
      })}
    </div>
  );
}

function taskHasContent(block: TaskCardBlockData): boolean {
  const sources: unknown = block.sources;
  return (
    block.details !== undefined ||
    block.output !== undefined ||
    (Array.isArray(sources) && sources.length > 0)
  );
}

/**
 * A standalone task card's revealed content (measured 2026-09-06): details
 * and output as 13px/19.07 rich text indented 20px, then the sources row
 * 4px below.
 */
function TaskCardContent({
  block,
  path,
}: {
  readonly block: TaskCardBlockData;
  readonly path: string;
}): ReactElement {
  const sources: unknown = block.sources;
  return (
    <>
      {block.details === undefined ? null : (
        <div {...stylex.props(styles.taskContentSection)}>
          <RichText block={block.details} compact path={`${path}.details`} />
        </div>
      )}
      {block.output === undefined ? null : (
        <div {...stylex.props(styles.taskContentSection)}>
          <RichText block={block.output} compact path={`${path}.output`} />
        </div>
      )}
      {Array.isArray(sources) && sources.length > 0 ? (
        <div {...stylex.props(styles.taskContentSection, styles.taskContentSources)}>
          <TaskSources sources={sources} />
        </div>
      ) : null}
    </>
  );
}

function TaskCard({
  block,
  path,
}: {
  readonly block: TaskCardBlockData;
  readonly path: string;
}): ReactElement {
  const status = taskStatus(block.status);
  const title = typeof block.title === "string" ? block.title : fallbackLabel(block, "task");
  return (
    <ToggleBar status={status} title={title}>
      {taskHasContent(block) ? <TaskCardContent block={block} path={path} /> : undefined}
    </ToggleBar>
  );
}

/**
 * A task inside an expanded plan (measured 2026-09-06): Slack lays the tasks
 * out as a timeline — a 12px indicator column carrying a 1px hairline through
 * a 5px status dot (or the 12px spinner) — beside a 31px header button whose
 * caret points down while the task's details and sources are shown, which
 * they are by default.
 */
function PlanTask({
  block,
  first,
  path,
}: {
  readonly block: TaskCardBlockData;
  readonly first: boolean;
  readonly path: string;
}): ReactElement {
  const [open, setOpen] = useState(true);
  const contentId = useId();
  const status = taskStatus(block.status);
  const title = typeof block.title === "string" ? block.title : fallbackLabel(block, "task");
  const collapsible = taskHasContent(block);
  const sources: unknown = block.sources;
  const header = (
    <>
      <span {...stylex.props(styles.planTaskTitle)}>{title}</span>
      {collapsible ? (
        <span {...stylex.props(styles.planTaskCaret)} aria-hidden="true">
          {open ? <ChevronDownIcon size={13} /> : <ChevronRightIcon size={13} />}
        </span>
      ) : null}
    </>
  );
  return (
    <div {...stylex.props(styles.planTask)} data-plan-task={status}>
      <div {...stylex.props(styles.planTaskIndicator)} aria-hidden="true">
        <span {...stylex.props(styles.planTaskLine, first && styles.planTaskLineFirst)} />
        <span {...stylex.props(styles.planTaskIcon)}>
          {status === "in_progress" ? (
            <span {...stylex.props(styles.planTaskSpinner)}>
              <LoaderCircleIcon size={12} />
            </span>
          ) : (
            <span
              {...stylex.props(
                styles.planTaskDot,
                (status === "complete" || status === "error") && styles.planTaskDotDone,
              )}
            />
          )}
        </span>
        <span {...stylex.props(styles.planTaskLine, styles.planTaskLineTail)} />
      </div>
      <div {...stylex.props(styles.planTaskBody, first && styles.planTaskBodyFirst)}>
        {collapsible ? (
          <button
            {...stylex.props(styles.planTaskHeader, styles.planTaskHeaderButton)}
            aria-controls={open ? contentId : undefined}
            aria-expanded={open}
            onClick={() => {
              setOpen((current) => !current);
            }}
            type="button"
          >
            {header}
          </button>
        ) : (
          <div {...stylex.props(styles.planTaskHeader)}>{header}</div>
        )}
        {collapsible ? (
          <div {...stylex.props(styles.planTaskContent)} hidden={!open} id={contentId}>
            {block.details === undefined ? null : (
              <RichText block={block.details} compact path={`${path}.details`} />
            )}
            {block.output === undefined ? null : (
              <RichText block={block.output} compact path={`${path}.output`} />
            )}
            {Array.isArray(sources) && sources.length > 0 ? (
              <TaskSources sources={sources} />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function TaskCardBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<TaskCardBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <TaskCard block={block} path={path} />
    </Frame>
  );
}

function isTaskCardBlockData(value: unknown): value is TaskCardBlockData {
  return isRecord(value) && value["type"] === "task_card";
}

export function PlanBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<PlanBlockData>): ReactElement {
  const tasks: unknown = block.tasks;
  const title = typeof block.title === "string" ? block.title : fallbackLabel(block, "plan");
  const taskList = Array.isArray(tasks) ? tasks : [];
  const statuses = taskList.filter(isTaskCardBlockData).map((task) => taskStatus(task.status));
  // The plan's own glyph summarises its tasks: spinning while any task runs,
  // a check once all are complete, otherwise the pending ring.
  const status: TaskStatus = statuses.includes("in_progress")
    ? "in_progress"
    : statuses.length > 0 && statuses.every((entry) => entry === "complete")
      ? "complete"
      : "pending";
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <ToggleBar status={status} title={title}>
        {taskList.length === 0 ? undefined : (
          <div {...stylex.props(styles.plan)}>
            {taskList.map((task, index) =>
              isTaskCardBlockData(task) ? (
                <PlanTask
                  block={task}
                  first={index === 0}
                  key={`${
                    typeof task["task_id"] === "string" ? task["task_id"] : "task"
                  }-${String(index)}`}
                  path={`${path}.tasks[${String(index)}]`}
                />
              ) : (
                <UnhandledNestedBlock
                  category="plan task"
                  key={`unknown-${String(index)}`}
                  value={task}
                />
              ),
            )}
          </div>
        )}
      </ToggleBar>
    </Frame>
  );
}
