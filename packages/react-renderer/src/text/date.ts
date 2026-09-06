const DATE_TOKEN_RE = /\{([a-z_]+)\}/g;

const MONTHS = [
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

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Where and when a date is being read; the server reads in UTC without a clock. */
export interface DateContext {
  /** Current time in seconds since the epoch, when a clock is available. */
  readonly now?: number | undefined;
  /** IANA zone the date is shown in; UTC when omitted. */
  readonly timeZone?: string | undefined;
}

interface ZonedDateParts {
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly month: number;
  readonly second: number;
  readonly weekday: number;
  readonly year: number;
}

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function ordinal(value: number): string {
  const remainder = value % 100;
  if (remainder >= 11 && remainder <= 13) {
    return `${String(value)}th`;
  }
  switch (value % 10) {
    case 1:
      return `${String(value)}st`;
    case 2:
      return `${String(value)}nd`;
    case 3:
      return `${String(value)}rd`;
    default:
      return `${String(value)}th`;
  }
}

function utcParts(date: Date): ZonedDateParts {
  return {
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    month: date.getUTCMonth(),
    second: date.getUTCSeconds(),
    weekday: date.getUTCDay(),
    year: date.getUTCFullYear(),
  };
}

/** Wall-clock parts of `date` in `timeZone`; falls back to UTC for unknown zones. */
function zonedParts(date: Date, timeZone: string | undefined): ZonedDateParts {
  if (timeZone === undefined || timeZone === "UTC") {
    return utcParts(date);
  }
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      hour: "numeric",
      hourCycle: "h23",
      minute: "numeric",
      month: "numeric",
      second: "numeric",
      timeZone,
      weekday: "short",
      year: "numeric",
    }).formatToParts(date);
  } catch {
    return utcParts(date);
  }
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "0";
  return {
    day: Number(read("day")),
    hour: Number(read("hour")) % 24,
    minute: Number(read("minute")),
    month: Number(read("month")) - 1,
    second: Number(read("second")),
    weekday: WEEKDAY_INDEX[read("weekday")] ?? 0,
    year: Number(read("year")),
  };
}

function numericDate(parts: ZonedDateParts): string {
  return `${String(parts.year)}-${pad(parts.month + 1)}-${pad(parts.day)}`;
}

/** Slack's 12-hour clock: "2:46 AM", "2:46:40 AM". */
function clock(parts: ZonedDateParts, seconds: boolean): string {
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const meridiem = parts.hour >= 12 ? "PM" : "AM";
  return `${String(hour12)}:${pad(parts.minute)}${seconds ? `:${pad(parts.second)}` : ""} ${meridiem}`;
}

/** "today" / "yesterday" / "tomorrow" for the pretty tokens, when a clock is known. */
function relativeDay(parts: ZonedDateParts, context: DateContext): string | undefined {
  if (context.now === undefined) {
    return undefined;
  }
  const today = zonedParts(new Date(context.now * 1000), context.timeZone);
  const dayNumber = (value: ZonedDateParts): number =>
    Date.UTC(value.year, value.month, value.day) / 86_400_000;
  switch (dayNumber(parts) - dayNumber(today)) {
    case 0:
      return "today";
    case -1:
      return "yesterday";
    case 1:
      return "tomorrow";
    default:
      return undefined;
  }
}

/** Slack's `{ago}`: "just now", "5 minutes ago", "2 years ago". */
function ago(timestamp: number, now: number): string {
  const elapsed = Math.max(0, now - timestamp);
  const unit = (count: number, name: string): string =>
    `${String(count)} ${name}${count === 1 ? "" : "s"} ago`;
  if (elapsed < 60) {
    return "just now";
  }
  if (elapsed < 3600) {
    return unit(Math.floor(elapsed / 60), "minute");
  }
  if (elapsed < 86_400) {
    return unit(Math.floor(elapsed / 3600), "hour");
  }
  if (elapsed < 30 * 86_400) {
    return unit(Math.floor(elapsed / 86_400), "day");
  }
  if (elapsed < 365 * 86_400) {
    return unit(Math.floor(elapsed / (30 * 86_400)), "month");
  }
  return unit(Math.floor(elapsed / (365 * 86_400)), "year");
}

function dateToken(
  token: string,
  timestamp: number,
  parts: ZonedDateParts,
  context: DateContext,
): string | undefined {
  const month = MONTHS[parts.month] ?? "";
  const shortMonth = SHORT_MONTHS[parts.month] ?? "";
  const weekday = WEEKDAYS[parts.weekday] ?? "";
  const year = String(parts.year);
  const pretty = relativeDay(parts, context);

  switch (token) {
    case "date_num":
      return numericDate(parts);
    // Slack renders {date_slash} month-first: 02/18/2014 (docs example for
    // timestamp 1392734382), matching this renderer's en-US date frame.
    case "date_slash":
      return `${pad(parts.month + 1)}/${pad(parts.day)}/${year}`;
    case "date_long":
    case "day_divider_pretty":
      return `${weekday}, ${month} ${ordinal(parts.day)}, ${year}`;
    case "date_long_pretty":
      return pretty ?? `${weekday}, ${month} ${ordinal(parts.day)}, ${year}`;
    // The Builder prints {date_long_full} with the ordinal, like {date}.
    case "date_long_full":
    case "date":
      return `${month} ${ordinal(parts.day)}, ${year}`;
    case "date_pretty":
      return pretty ?? `${month} ${ordinal(parts.day)}, ${year}`;
    case "date_short":
      return `${shortMonth} ${String(parts.day)}, ${year}`;
    case "date_short_pretty":
      return pretty ?? `${shortMonth} ${String(parts.day)}, ${year}`;
    case "time":
      return clock(parts, false);
    case "time_secs":
      return clock(parts, true);
    case "ago":
      return context.now === undefined ? undefined : ago(timestamp, context.now);
    default:
      return undefined;
  }
}

/**
 * Formats Slack date tokens the way the Block Kit Builder prints them
 * (measured 2026-09-06): 12-hour clock with AM/PM, ordinal days, the pretty
 * tokens collapsing to today/yesterday/tomorrow, `{ago}` relative to now.
 * Without a context the date is read in UTC without a clock — the server's
 * deterministic frame — and clock-dependent tokens (`{ago}`) use Slack's
 * supplied fallback.
 */
export function formatSlackDate(
  timestamp: number,
  format: string,
  fallback?: string,
  context: DateContext = {},
): string {
  const date = new Date(timestamp * 1000);
  if (!Number.isFinite(timestamp) || Number.isNaN(date.getTime())) {
    return fallback ?? String(timestamp);
  }
  const parts = zonedParts(date, context.timeZone);

  let unsupported = false;
  const formatted = format.replace(DATE_TOKEN_RE, (_match, token: string) => {
    const replacement = dateToken(token, timestamp, parts, context);
    if (replacement === undefined) {
      unsupported = true;
      return "";
    }
    return replacement;
  });

  if (format.length === 0 || unsupported) {
    return fallback ?? numericDate(parts);
  }
  return formatted;
}
