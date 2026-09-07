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

export interface DateContext {
  readonly now?: number | undefined;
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

function zonedParts(date: Date, timeZone: string | undefined): ZonedDateParts {
  if (timeZone === undefined || timeZone === "UTC") {
    return utcParts(date);
  }
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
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
    const value: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
    for (const part of parts) {
      value[part.type] = part.value;
    }
    return {
      day: Number(value["day"] ?? "0"),
      hour: Number(value["hour"] ?? "0") % 24,
      minute: Number(value["minute"] ?? "0"),
      month: Number(value["month"] ?? "0") - 1,
      second: Number(value["second"] ?? "0"),
      weekday: WEEKDAY_INDEX[value["weekday"] ?? ""] ?? 0,
      year: Number(value["year"] ?? "0"),
    };
  } catch {
    return utcParts(date);
  }
}

function numericDate(parts: ZonedDateParts): string {
  return `${String(parts.year)}-${pad(parts.month + 1)}-${pad(parts.day)}`;
}

function clock(parts: ZonedDateParts, seconds: boolean): string {
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const meridiem = parts.hour >= 12 ? "PM" : "AM";
  return `${String(hour12)}:${pad(parts.minute)}${seconds ? `:${pad(parts.second)}` : ""} ${meridiem}`;
}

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
  const longDate = `${weekday}, ${month} ${ordinal(parts.day)}, ${year}`;
  const fullDate = `${month} ${ordinal(parts.day)}, ${year}`;
  const shortDate = `${shortMonth} ${String(parts.day)}, ${year}`;

  switch (token) {
    case "date_num":
      return numericDate(parts);
    // Slack renders {date_slash} month-first: 02/18/2014 (docs example for
    // timestamp 1392734382), matching this renderer's en-US date frame.
    case "date_slash":
      return `${pad(parts.month + 1)}/${pad(parts.day)}/${year}`;
    case "date_long":
    case "day_divider_pretty":
      return longDate;
    case "date_long_pretty":
      return relativeDay(parts, context) ?? longDate;
    case "date_long_full":
    case "date":
      return fullDate;
    case "date_pretty":
      return relativeDay(parts, context) ?? fullDate;
    case "date_short":
      return shortDate;
    case "date_short_pretty":
      return relativeDay(parts, context) ?? shortDate;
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
