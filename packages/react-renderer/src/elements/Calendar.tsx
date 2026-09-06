import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, type KeyboardEvent, type ReactElement } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "../icons.js";
import { styles } from "../styles.js";

/**
 * Slack's date-picker calendar (measured in the Builder 2026-09-06): a
 * 349px popover — 16px padding around an 8px-padded month view — with a 32px
 * header (double and single chevrons around a bold month title) and a
 * collapsed table of 43×41 cells whose 44×42 day buttons overlap by 1px so
 * their borders form a single grid; the filled shape's outer corners are
 * rounded 4px, the picked day fills link-blue, today reads link-blue, and
 * hovering tints a day. Weeks start on Sunday and only the month's own days
 * are drawn.
 */

export interface CalendarDate {
  readonly day: number;
  /** 1–12 */
  readonly month: number;
  readonly year: number;
}

const WEEKDAY_HEADINGS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** "March 14th, 2026" — how Slack's 36px date fields print their value. */
export function longDateLabel({ day, month, year }: CalendarDate): string {
  const mod100 = day % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? "th"
      : (["th", "st", "nd", "rd", "th", "th", "th", "th", "th", "th"][day % 10] ?? "th");
  return `${MONTH_NAMES[month - 1] ?? ""} ${String(day)}${suffix}, ${String(year)}`;
}

export function isoDate({ day, month, year }: CalendarDate): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Parse Slack's YYYY-MM-DD; undefined for anything else. */
export function parseIsoDate(value: string | undefined): CalendarDate | undefined {
  if (value === undefined) {
    return undefined;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return undefined;
  }
  return { day, month, year };
}

/** Date.UTC maps years 0–99 to 1900–1999; build dates through setUTCFullYear instead. */
function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

function daysInMonth(year: number, month: number): number {
  return utcDate(year, month, 0).getUTCDate();
}

/** Shift a month by `delta` months (day clamped to the target month). */
export function addMonths(date: CalendarDate, delta: number): CalendarDate {
  const index = date.year * 12 + (date.month - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { day: Math.min(date.day, daysInMonth(year, month)), month, year };
}

/** Shift a date by `delta` days. */
export function addDays(date: CalendarDate, delta: number): CalendarDate {
  const shifted = utcDate(date.year, date.month - 1, date.day + delta);
  return {
    day: shifted.getUTCDate(),
    month: shifted.getUTCMonth() + 1,
    year: shifted.getUTCFullYear(),
  };
}

function sameDay(a: CalendarDate | undefined, b: CalendarDate | undefined): boolean {
  return (
    a !== undefined &&
    b !== undefined &&
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day
  );
}

/** Weeks of the month as rows of day numbers (0 for cells outside the month). */
function monthGrid(year: number, month: number): readonly (readonly number[])[] {
  const firstWeekday = utcDate(year, month - 1, 1).getUTCDay();
  const total = daysInMonth(year, month);
  const cells: number[] = Array.from({ length: firstWeekday }, () => 0);
  for (let day = 1; day <= total; day += 1) {
    cells.push(day);
  }
  while (cells.length % 7 !== 0) {
    cells.push(0);
  }
  const rows: number[][] = [];
  for (let start = 0; start < cells.length; start += 7) {
    rows.push(cells.slice(start, start + 7));
  }
  return rows;
}

export interface CalendarProps {
  /** Keyboard cursor; drawn like a hovered day when it is neither picked nor today. */
  readonly active?: CalendarDate | undefined;
  readonly id: string;
  readonly month: CalendarDate;
  /** Adds Slack's "Clear selection" footer (the datetimepicker's calendar). */
  readonly onClear?: (() => void) | undefined;
  readonly onClose: () => void;
  /** The field's key handling (arrows, PageUp/PageDown, Enter), for when the dialog holds focus. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  readonly onMonthChange: (delta: number) => void;
  readonly onPick: (date: CalendarDate) => void;
  readonly selected?: CalendarDate | undefined;
  readonly today: CalendarDate;
  /** Opened upward because the viewport had no room below the field. */
  readonly above: boolean;
  /** Medium fields inset the popover 4px from their end edge. */
  readonly inset: boolean;
  /** Opened from the caret trigger: focus moves into the calendar, as in Slack. */
  readonly takeFocus: boolean;
}

export function Calendar({
  above,
  active,
  id,
  inset,
  month,
  onClear,
  onClose,
  onKeyDown: onFieldKeyDown,
  onMonthChange,
  onPick,
  selected,
  takeFocus,
  today,
}: CalendarProps): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeFocus) {
      rootRef.current?.focus();
    }
  }, [takeFocus]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    // Keys pressed on the nav or day buttons act on the buttons themselves.
    if (event.target === event.currentTarget) {
      onFieldKeyDown(event);
    }
  };
  const rows = monthGrid(month.year, month.month);
  const has = (row: number, column: number): boolean => (rows[row]?.[column] ?? 0) !== 0;
  const navButton = (label: string, delta: number, icon: ReactElement): ReactElement => (
    <button
      {...stylex.props(styles.calendarNav)}
      aria-label={label}
      onClick={() => {
        onMonthChange(delta);
      }}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      type="button"
    >
      {icon}
    </button>
  );
  return (
    <div
      {...stylex.props(
        styles.calendarPopover,
        above && styles.calendarPopoverAbove,
        inset && styles.calendarPopoverInset,
      )}
      aria-label={`${MONTH_NAMES[month.month - 1] ?? ""} ${String(month.year)}`}
      data-popover="calendar"
      id={id}
      onKeyDown={onKeyDown}
      ref={rootRef}
      role="dialog"
      tabIndex={-1}
    >
      <div {...stylex.props(styles.calendar)}>
        <div {...stylex.props(styles.calendarHeader)}>
          {navButton("Previous year", -12, <ChevronsLeftIcon size={20} />)}
          {navButton("Previous month", -1, <ChevronLeftIcon size={20} />)}
          <span {...stylex.props(styles.calendarTitle)} aria-live="polite">
            {MONTH_NAMES[month.month - 1]} {month.year}
          </span>
          {navButton("Next month", 1, <ChevronRightIcon size={20} />)}
          {navButton("Next year", 12, <ChevronsRightIcon size={20} />)}
        </div>
        <table {...stylex.props(styles.calendarTable)} role="grid">
          <thead>
            <tr>
              {WEEKDAY_HEADINGS.map((heading) => (
                <th {...stylex.props(styles.calendarWeekday)} key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((day, column) => {
                  if (day === 0) {
                    return <td {...stylex.props(styles.calendarCell)} key={column} />;
                  }
                  const date: CalendarDate = { day, month: month.month, year: month.year };
                  const isSelected = sameDay(date, selected);
                  const isToday = sameDay(date, today);
                  const isActive = !isSelected && !isToday && sameDay(date, active);
                  const noLeft = !has(rowIndex, column - 1);
                  const noRight = !has(rowIndex, column + 1);
                  const noAbove = !has(rowIndex - 1, column);
                  const noBelow = !has(rowIndex + 1, column);
                  return (
                    <td {...stylex.props(styles.calendarCell)} key={column}>
                      <button
                        {...stylex.props(
                          styles.calendarDay,
                          noAbove && noLeft && styles.calendarDayTopStart,
                          noAbove && noRight && styles.calendarDayTopEnd,
                          noBelow && noLeft && styles.calendarDayBottomStart,
                          noBelow && noRight && styles.calendarDayBottomEnd,
                          isToday && styles.calendarDayToday,
                          isActive && styles.calendarDayActive,
                          isSelected && styles.calendarDaySelected,
                        )}
                        aria-current={isToday ? "date" : undefined}
                        aria-pressed={isSelected}
                        data-date={isoDate(date)}
                        onClick={() => {
                          onPick(date);
                        }}
                        onMouseDown={(event) => {
                          event.preventDefault();
                        }}
                        tabIndex={-1}
                        type="button"
                      >
                        {day}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onClear === undefined ? null : (
        <div {...stylex.props(styles.calendarClear)}>
          <button
            {...stylex.props(styles.calendarClearButton)}
            onClick={onClear}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            type="button"
          >
            Clear selection
          </button>
        </div>
      )}
    </div>
  );
}
