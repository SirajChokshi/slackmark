/**
 * Surrogate-pair-safe string truncation.
 *
 * `String.prototype.slice` counts UTF-16 code units, so a cut can land between
 * the high and low half of a surrogate pair (astral chars: emoji, some CJK).
 * A lone surrogate is malformed UTF-16 — Slack rejects such payloads with
 * `invalid_blocks` — so every truncation site must back off one unit instead.
 * Unicode ranges: https://unicode.org/faq/utf_bom.html#utf16-2
 */

const HIGH_SURROGATE_MIN = 0xd800;
const HIGH_SURROGATE_MAX = 0xdbff;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_MAX = 0xdfff;

/**
 * Largest cut index ≤ `end` that does not split a surrogate pair in `text`.
 * `end` is clamped into `[0, text.length]`.
 */
export function surrogateSafeEnd(text: string, end: number): number {
  if (end <= 0) {
    return 0;
  }
  if (end >= text.length) {
    return text.length;
  }
  const before = text.charCodeAt(end - 1);
  const after = text.charCodeAt(end);
  if (
    before >= HIGH_SURROGATE_MIN &&
    before <= HIGH_SURROGATE_MAX &&
    after >= LOW_SURROGATE_MIN &&
    after <= LOW_SURROGATE_MAX
  ) {
    return end - 1;
  }
  return end;
}

/**
 * `text.slice(0, max)` that never splits a surrogate pair: when the cut would
 * land mid-pair, the whole pair is dropped (result is `max - 1` units).
 */
export function sliceSurrogateSafe(text: string, max: number): string {
  return text.slice(0, surrogateSafeEnd(text, max));
}
