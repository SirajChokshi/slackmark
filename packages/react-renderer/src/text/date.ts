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

function utcNumericDate(date: Date): string {
  return `${String(date.getUTCFullYear())}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )}`;
}

function dateToken(token: string, date: Date): string | undefined {
  const day = date.getUTCDate();
  const month = MONTHS[date.getUTCMonth()] ?? "";
  const shortMonth = SHORT_MONTHS[date.getUTCMonth()] ?? "";
  const weekday = WEEKDAYS[date.getUTCDay()] ?? "";
  const year = date.getUTCFullYear();

  switch (token) {
    case "date_num":
      return utcNumericDate(date);
    // Slack renders {date_slash} month-first: 02/18/2014 (docs example for
    // timestamp 1392734382), matching this renderer's en-US date frame.
    case "date_slash":
      return `${pad(date.getUTCMonth() + 1)}/${pad(day)}/${String(year)}`;
    case "date_long":
    case "date_long_pretty":
    case "day_divider_pretty":
      return `${weekday}, ${month} ${ordinal(day)}, ${String(year)}`;
    case "date_long_full":
      return `${month} ${String(day)}, ${String(year)}`;
    // {date} renders "February 18th, 2014" (ordinal + year), not "February 18".
    case "date":
    case "date_pretty":
      return `${month} ${ordinal(day)}, ${String(year)}`;
    case "date_short":
    case "date_short_pretty":
      return `${shortMonth} ${String(day)}, ${String(year)}`;
    case "time":
      return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
    case "time_secs":
      return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
    default:
      return undefined;
  }
}

/**
 * Formats Slack date tokens deterministically in UTC. Relative tokens such as
 * `{ago}` require a clock, so they intentionally use Slack's supplied fallback.
 */
export function formatSlackDate(timestamp: number, format: string, fallback?: string): string {
  const date = new Date(timestamp * 1000);
  if (!Number.isFinite(timestamp) || Number.isNaN(date.getTime())) {
    return fallback ?? String(timestamp);
  }

  let unsupported = false;
  const formatted = format.replace(DATE_TOKEN_RE, (_match, token: string) => {
    const replacement = dateToken(token, date);
    if (replacement === undefined) {
      unsupported = true;
      return "";
    }
    return replacement;
  });

  if (format.length === 0 || unsupported) {
    return fallback ?? utcNumericDate(date);
  }
  return formatted;
}
