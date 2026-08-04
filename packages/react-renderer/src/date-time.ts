const SLACK_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SLACK_TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MIN_TEN_DIGIT_TIMESTAMP = 1_000_000_000;
const MAX_TEN_DIGIT_TIMESTAMP = 9_999_999_999;
const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function isValidSlackDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const match = SLACK_DATE_RE.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthLength = DAYS_PER_MONTH[month - 1];
  if (year < 1 || monthLength === undefined) {
    return false;
  }
  const adjustedMonthLength = month === 2 && isLeapYear(year) ? 29 : monthLength;
  return day >= 1 && day <= adjustedMonthLength;
}

export function isValidSlackTime(value: unknown): value is string {
  return typeof value === "string" && SLACK_TIME_RE.test(value);
}

export function isValidSlackTimestamp(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_TEN_DIGIT_TIMESTAMP &&
    value <= MAX_TEN_DIGIT_TIMESTAMP
  );
}

export function isValidIanaTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}
