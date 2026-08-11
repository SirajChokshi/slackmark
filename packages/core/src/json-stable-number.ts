/**
 * JSON-stable decimal classification shared by data_table numeric cells and
 * mermaid pie/xychart tokens.
 *
 * `JSON.stringify` rewrites `-0` as `0`. IEEE-754 silently rewrites integers
 * outside the safe range (`9007199254740993` becomes `9007199254740992`).
 * `String(n)` uses scientific notation for `|n| < 1e-6` and `|n| >= 1e21`, so
 * the round-trip lexeme is parsed with an exponent group even when the source
 * grammar (mermaid) does not allow `e`.
 *
 * Source `match` capture groups: [1] optional minus, [2] integer digits,
 * [3] optional fraction digits, [4] optional exponent.
 */

const JS_NUMBER_RE = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:e([+-]?[0-9]+))?$/iu;

export type JsonStableNumberParse =
  | { readonly kind: "finite"; readonly value: number }
  | { readonly kind: "non_finite" }
  | { readonly kind: "unsafe" };

interface CanonicalDecimal {
  readonly negative: boolean;
  readonly digits: string;
  readonly exponent: number;
}

export function classifyJsonStableNumber(
  lexical: string,
  match: RegExpExecArray,
): JsonStableNumberParse {
  const value = Number(lexical);
  if (!Number.isFinite(value)) {
    return { kind: "non_finite" };
  }
  const roundTrip = JS_NUMBER_RE.exec(String(value));
  if (Object.is(value, -0) || roundTrip === null || !sameCanonicalDecimal(match, roundTrip)) {
    return { kind: "unsafe" };
  }
  return { kind: "finite", value };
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
  const parsedExponent = Number(match[4] ?? "0");
  if (!Number.isSafeInteger(parsedExponent)) {
    return undefined;
  }
  let last = combined.length;
  while (last > first && combined[last - 1] === "0") {
    last -= 1;
  }
  const exponent = parsedExponent - fraction.length + (combined.length - last);
  if (!Number.isSafeInteger(exponent)) {
    return undefined;
  }
  return {
    negative: match[1] === "-",
    digits: combined.slice(first, last),
    exponent,
  };
}
