import type { Node, Text } from "mdast";
import { decodeString } from "micromark-util-decode-string";

const SOURCE_TRANSFORM_RE = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;

const EMPTY_SOURCE_PROTECTION = new Uint32Array(0);
const BYTE_ORDER_MARK = "\uFEFF";

export function sourceForNode(node: Node, source: string): string | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined) {
    return undefined;
  }

  // micromark consumes a leading BOM before tokenization, so every reported
  // offset uses the BOM-stripped document while the caller retains exact input.
  const sourceOffset = source.startsWith(BYTE_ORDER_MARK) ? 1 : 0;
  return source.slice(start + sourceOffset, end + sourceOffset);
}

/**
 * Map decoded text offsets back to source transformations in one pass.
 * Prefix sums make both point and candidate-range checks constant time.
 */
export function sourceProtectionForText(node: Text, source: string): Uint32Array {
  const raw = sourceForNode(node, source);
  if (raw === undefined || raw === node.value) {
    return EMPTY_SOURCE_PROTECTION;
  }

  const decodedParts: string[] = [];
  const protectedOffsets = new Set<number>();
  let decodedLength = 0;
  let rawCursor = 0;
  for (const match of raw.matchAll(SOURCE_TRANSFORM_RE)) {
    const matchIndex = match.index;
    appendRaw(raw.slice(rawCursor, matchIndex));
    const encoded = match[0];
    const decoded = decodeString(encoded);
    appendValue(decoded.replaceAll("\0", "\uFFFD"), decoded !== encoded);
    rawCursor = matchIndex + encoded.length;
  }
  appendRaw(raw.slice(rawCursor));

  const decoded = decodedParts.join("");
  if (decoded !== node.value) {
    return (
      alignContainerProtection(decoded, node.value, protectedOffsets) ??
      fullyProtected(node.value.length)
    );
  }
  if (protectedOffsets.size === 0) {
    return EMPTY_SOURCE_PROTECTION;
  }

  const protection = new Uint32Array(node.value.length + 1);
  for (let index = 0; index < node.value.length; index += 1) {
    protection[index + 1] = (protection[index] ?? 0) + Number(protectedOffsets.has(index));
  }
  return protection;

  function appendValue(value: string, protect: boolean): void {
    decodedParts.push(value);
    if (protect) {
      for (let index = 0; index < value.length; index += 1) {
        protectedOffsets.add(decodedLength + index);
      }
    }
    decodedLength += value.length;
  }

  function appendRaw(value: string): void {
    let segmentStart = 0;
    for (let index = 0; index < value.length; index += 1) {
      const character = value[index];
      if (character !== "\0") {
        continue;
      }
      appendValue(value.slice(segmentStart, index), false);
      appendValue("\uFFFD", true);
      segmentStart = index + 1;
    }
    appendValue(value.slice(segmentStart), false);
  }
}

/**
 * Text positions spanning container continuations include source-only quote
 * markers and list indentation. Align each decoded source line to the value's
 * suffix so those prefixes are ignored without losing protection elsewhere.
 */
function alignContainerProtection(
  decoded: string,
  value: string,
  protectedOffsets: ReadonlySet<number>,
): Uint32Array | undefined {
  const mappedProtection = new Uint8Array(value.length);
  let decodedStart = 0;
  let valueStart = 0;
  while (decodedStart < decoded.length || valueStart < value.length) {
    const decodedEnd = lineEnd(decoded, decodedStart);
    const valueEnd = lineEnd(value, valueStart);
    const decodedLength = decodedEnd - decodedStart;
    const valueLength = valueEnd - valueStart;
    const prefixLength = decodedLength - valueLength;
    if (prefixLength < 0) {
      return undefined;
    }

    const alignedStart = decodedStart + prefixLength;
    if (
      !isUnprotectedContainerPrefix(decoded, decodedStart, alignedStart, protectedOffsets) ||
      decoded.slice(alignedStart, decodedEnd) !== value.slice(valueStart, valueEnd)
    ) {
      return undefined;
    }
    copyProtection(mappedProtection, valueStart, protectedOffsets, alignedStart, valueLength);

    const decodedNext = lineBreakEnd(decoded, decodedEnd);
    const valueNext = lineBreakEnd(value, valueEnd);
    const decodedBreak = decoded.slice(decodedEnd, decodedNext);
    const valueBreak = value.slice(valueEnd, valueNext);
    if (decodedBreak !== valueBreak) {
      return undefined;
    }
    copyProtection(mappedProtection, valueEnd, protectedOffsets, decodedEnd, decodedBreak.length);
    decodedStart = decodedNext;
    valueStart = valueNext;
  }

  return protectionFromCharacters(mappedProtection);
}

function lineEnd(value: string, start: number): number {
  let index = start;
  while (index < value.length && value[index] !== "\r" && value[index] !== "\n") {
    index += 1;
  }
  return index;
}

function lineBreakEnd(value: string, start: number): number {
  if (value[start] === "\r" && value[start + 1] === "\n") {
    return start + 2;
  }
  return value[start] === "\r" || value[start] === "\n" ? start + 1 : start;
}

function isUnprotectedContainerPrefix(
  value: string,
  start: number,
  end: number,
  protectedOffsets: ReadonlySet<number>,
): boolean {
  for (let index = start; index < end; index += 1) {
    const character = value[index];
    if (
      protectedOffsets.has(index) ||
      (character !== " " && character !== "\t" && character !== ">")
    ) {
      return false;
    }
  }
  return true;
}

function copyProtection(
  target: Uint8Array,
  targetStart: number,
  protectedOffsets: ReadonlySet<number>,
  sourceStart: number,
  length: number,
): void {
  for (let index = 0; index < length; index += 1) {
    if (protectedOffsets.has(sourceStart + index)) {
      target[targetStart + index] = 1;
    }
  }
}

function protectionFromCharacters(characters: Uint8Array): Uint32Array {
  if (!characters.includes(1)) {
    return EMPTY_SOURCE_PROTECTION;
  }
  const protection = new Uint32Array(characters.length + 1);
  for (let index = 0; index < characters.length; index += 1) {
    protection[index + 1] = (protection[index] ?? 0) + (characters[index] ?? 0);
  }
  return protection;
}

function fullyProtected(length: number): Uint32Array {
  const protection = new Uint32Array(length + 1);
  for (let index = 0; index < length; index += 1) {
    protection[index + 1] = index + 1;
  }
  return protection;
}
