import type { Node, Text } from "mdast";
import { decodeString } from "micromark-util-decode-string";

const SOURCE_TRANSFORM_RE = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;
const LINE_ENDING_RE = /\r\n?|\n/g;

const EMPTY_SOURCE_PROTECTION = new Uint32Array(0);

export function sourceForNode(node: Node, source: string): string | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? undefined : source.slice(start, end);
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
    appendValue(normalizeSource(decoded), decoded !== encoded);
    rawCursor = matchIndex + encoded.length;
  }
  appendRaw(raw.slice(rawCursor));

  if (decodedParts.join("") !== node.value) {
    return fullyProtected(node.value.length);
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
      if (character !== "\0" && character !== "\r") {
        continue;
      }
      appendValue(value.slice(segmentStart, index), false);
      if (character === "\r" && value[index + 1] === "\n") {
        index += 1;
      }
      appendValue(character === "\0" ? "\uFFFD" : "\n", true);
      segmentStart = index + 1;
    }
    appendValue(value.slice(segmentStart), false);
  }
}

function fullyProtected(length: number): Uint32Array {
  const protection = new Uint32Array(length + 1);
  for (let index = 0; index < length; index += 1) {
    protection[index + 1] = index + 1;
  }
  return protection;
}

function normalizeSource(value: string): string {
  return value.replaceAll("\0", "\uFFFD").replace(LINE_ENDING_RE, "\n");
}
