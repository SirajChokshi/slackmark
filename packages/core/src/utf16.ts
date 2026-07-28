/**
 * Grapheme-safe boundaries under slackmark's conservative UTF-16 accounting.
 *
 * `Intl.Segmenter` implements Unicode extended grapheme clusters and is part of
 * the ES2023 runtime contract used by core. Grapheme segmentation is not
 * locale-sensitive, so the runtime default locale cannot change these cuts.
 * Slack documents limits as "characters" without defining the counting unit;
 * retaining the existing `string.length` accounting cannot exceed a code-point
 * limit and avoids changing the package's established budget semantics.
 * https://unicode.org/reports/tr29/#Grapheme_Cluster_Boundaries
 */

import { ELLIPSIS } from "./constants.js";

const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const HIGH_SURROGATE_MIN = 0xd800;
const HIGH_SURROGATE_MAX = 0xdbff;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_MAX = 0xdfff;

/**
 * Largest cut index ≤ `end` that does not split a surrogate pair in `text`.
 * `end` is clamped into `[0, text.length]`.
 */
function surrogateSafeEnd(text: string, end: number): number {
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

/** Largest extended-grapheme boundary at or before a UTF-16 code-unit limit. */
export function graphemeSafeEnd(text: string, end: number): number {
  if (end <= 0) {
    return 0;
  }
  if (end >= text.length) {
    return text.length;
  }
  const segment = GRAPHEME_SEGMENTER.segment(text).containing(end);
  return segment?.index ?? surrogateSafeEnd(text, end);
}

/** `text.slice(0, max)` that never ends inside an extended grapheme cluster. */
export function sliceGraphemeSafe(text: string, max: number): string {
  return text.slice(0, graphemeSafeEnd(text, max));
}

/**
 * Grapheme-safe truncation for a required non-empty Slack field.
 *
 * An empty source remains empty so source-specific defaults stay at call sites.
 * A zero quota also remains empty because no non-empty output can fit.
 */
export function sliceRequiredGraphemeSafe(text: string, max: number): string {
  const sliced = sliceGraphemeSafe(text, max);
  if (sliced.length > 0 || text.length === 0 || max < ELLIPSIS.length) {
    return sliced;
  }
  return ELLIPSIS;
}

/**
 * Split on grapheme boundaries while keeping every chunk within `max` UTF-16
 * units. A single over-limit cluster has no boundary satisfying both rules, so
 * it is split at code-point boundaries to preserve quota and exact rejoin.
 */
export function splitGraphemeSafe(text: string, max: number): string[] {
  const chunks: string[] = [];
  const segments = GRAPHEME_SEGMENTER.segment(text);
  let start = 0;

  // Direct boundary lookup avoids Node 20's costly per-grapheme Segments iterator.
  while (start < text.length) {
    const requestedEnd = Math.min(start + max, text.length);
    if (requestedEnd === text.length) {
      chunks.push(text.slice(start));
      break;
    }

    const containing = segments.containing(requestedEnd);
    if (containing === undefined) {
      const end = surrogateSafeEnd(text, requestedEnd);
      chunks.push(text.slice(start, end));
      start = end;
      continue;
    }

    if (containing.index > start) {
      chunks.push(text.slice(start, containing.index));
      start = containing.index;
      continue;
    }

    splitOverLimitGrapheme(containing.segment, max, chunks);
    start += containing.segment.length;
  }
  return chunks;
}

function splitOverLimitGrapheme(grapheme: string, max: number, chunks: string[]): void {
  let start = 0;
  while (start < grapheme.length) {
    const end = surrogateSafeEnd(grapheme, start + max);
    chunks.push(grapheme.slice(start, end));
    start = end;
  }
}
