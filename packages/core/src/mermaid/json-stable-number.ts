/**
 * Parse a mermaid decimal token (`-?\d+(?:\.\d+)?`) only when the JS number is
 * finite, not `-0`, and canonically equal to the source lexeme.
 *
 * `JSON.stringify` rewrites `-0` as `0`. IEEE-754 silently rewrites integers
 * outside the safe range (`9007199254740993` becomes `9007199254740992`).
 * The same lexical/canonical check as data_table numeric cells.
 */
const MERMAID_DECIMAL_RE = /^(-?)(\d+)(?:\.(\d+))?$/u;

interface CanonicalDecimal {
  readonly negative: boolean;
  readonly digits: string;
  readonly exponent: number;
}

export function parseJsonStableNumber(token: string): number | undefined {
  const match = MERMAID_DECIMAL_RE.exec(token);
  if (match === null) {
    return undefined;
  }
  const value = Number(token);
  if (!Number.isFinite(value) || Object.is(value, -0)) {
    return undefined;
  }
  const roundTrip = MERMAID_DECIMAL_RE.exec(String(value));
  if (roundTrip === null || !sameCanonicalDecimal(match, roundTrip)) {
    return undefined;
  }
  return value;
}

function sameCanonicalDecimal(left: RegExpExecArray, right: RegExpExecArray): boolean {
  const a = canonicalDecimal(left);
  const b = canonicalDecimal(right);
  return (
    a !== undefined &&
    b !== undefined &&
    a.negative === b.negative &&
    a.digits === b.digits &&
    a.exponent === b.exponent
  );
}

function canonicalDecimal(match: RegExpExecArray): CanonicalDecimal | undefined {
  const integer = match[2];
  if (integer === undefined) {
    return undefined;
  }
  const fraction = match[3] ?? "";
  const combined = `${integer}${fraction}`;
  let first = 0;
  while (first < combined.length && combined[first] === "0") {
    first += 1;
  }
  if (first === combined.length) {
    return { negative: false, digits: "0", exponent: 0 };
  }
  let last = combined.length;
  while (last > first && combined[last - 1] === "0") {
    last -= 1;
  }
  const exponent = combined.length - last - fraction.length;
  return {
    negative: match[1] === "-",
    digits: combined.slice(first, last),
    exponent,
  };
}
