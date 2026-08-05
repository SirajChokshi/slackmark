export type UnknownRecord = Readonly<Record<string, unknown>>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function discriminator(value: unknown): string | undefined {
  if (!isRecord(value) || !Object.hasOwn(value, "type")) {
    return undefined;
  }
  return typeof value["type"] === "string" ? value["type"] : undefined;
}

export function blockIdentifier(value: unknown): string | undefined {
  if (!isRecord(value) || !Object.hasOwn(value, "block_id")) {
    return undefined;
  }
  return typeof value["block_id"] === "string" ? value["block_id"] : undefined;
}

const FNV_OFFSET_BASIS = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const SECOND_HASH_SEED = 2_654_435_761;

function encodeString(value: string): string {
  return `${String(value.length)}:${value}`;
}

function stableValueSignature(value: unknown, seen: Map<object, number>): string {
  switch (typeof value) {
    case "undefined":
      return "undefined";
    case "boolean":
      return value ? "boolean:true" : "boolean:false";
    case "number":
      return `number:${Object.is(value, -0) ? "-0" : String(value)}`;
    case "bigint":
      return `bigint:${String(value)}`;
    case "string":
      return `string:${encodeString(value)}`;
    case "symbol":
      return `symbol:${encodeString(value.description ?? "")}`;
    case "function":
      return `function:${encodeString(value.name)}`;
    case "object": {
      if (value === null) {
        return "null";
      }
      const reference = seen.get(value);
      if (reference !== undefined) {
        return `reference:${String(reference)}`;
      }
      seen.set(value, seen.size);
      if (Array.isArray(value)) {
        return `array:[${value.map((item) => stableValueSignature(item, seen)).join(",")}]`;
      }
      const entries = Object.keys(value)
        .toSorted()
        .map((key) => {
          let member: unknown;
          try {
            member = Reflect.get(value, key);
          } catch {
            member = "[unreadable]";
          }
          return `${encodeString(key)}=${stableValueSignature(member, seen)}`;
        });
      return `object:{${entries.join(",")}}`;
    }
  }
  return "unknown";
}

function signatureFingerprint(signature: string): string {
  let first = FNV_OFFSET_BASIS;
  let second = SECOND_HASH_SEED;
  for (let index = 0; index < signature.length; index += 1) {
    const code = signature.charCodeAt(index);
    first = Math.imul(first ^ code, FNV_PRIME);
    second = Math.imul(second ^ code, FNV_PRIME) + index;
  }
  return `${String(signature.length)}:${(first >>> 0).toString(36)}:${(second >>> 0).toString(36)}`;
}

interface AmbiguousBlockKey {
  readonly group: string;
  readonly index: number;
  readonly signature: string;
}

/**
 * Uses a non-empty block_id only when it is unique among siblings. Ambiguous
 * IDs fall back to immutable payload content so reorders do not move local
 * component state between distinguishable blocks. Byte-identical siblings
 * receive occurrence suffixes because their payloads expose no identity.
 */
export function blockKeys(values: readonly unknown[]): readonly string[] {
  const identifierCounts = new Map<string, number>();
  for (const value of values) {
    const identifier = blockIdentifier(value);
    if (identifier !== undefined && identifier.length > 0) {
      identifierCounts.set(identifier, (identifierCounts.get(identifier) ?? 0) + 1);
    }
  }

  const keys = Array.from({ length: values.length }, () => "");
  const ambiguous: AmbiguousBlockKey[] = [];
  const signaturesByGroup = new Map<string, Set<string>>();
  values.forEach((value, index) => {
    const identifier = blockIdentifier(value);
    if (
      identifier !== undefined &&
      identifier.length > 0 &&
      identifierCounts.get(identifier) === 1
    ) {
      keys[index] = `id:${encodeString(identifier)}`;
      return;
    }

    const signature = stableValueSignature(value, new Map<object, number>());
    const scope =
      identifier === undefined || identifier.length === 0
        ? "unidentified"
        : `duplicate:${encodeString(identifier)}`;
    const group = `${scope}:content:${signatureFingerprint(signature)}`;
    const groupSignatures = signaturesByGroup.get(group) ?? new Set<string>();
    groupSignatures.add(signature);
    signaturesByGroup.set(group, groupSignatures);
    ambiguous.push({ group, index, signature });
  });

  const signatureRanks = new Map<string, ReadonlyMap<string, number>>();
  for (const [group, signatures] of signaturesByGroup) {
    signatureRanks.set(
      group,
      new Map([...signatures].toSorted().map((signature, index) => [signature, index])),
    );
  }

  const occurrences = new Map<string, number>();
  for (const candidate of ambiguous) {
    const rank = signatureRanks.get(candidate.group)?.get(candidate.signature) ?? 0;
    const base = `${candidate.group}:collision:${String(rank)}`;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    keys[candidate.index] = `${base}:occurrence:${String(occurrence)}`;
  }
  return keys;
}

export function textObjectText(value: unknown): string | undefined {
  return isRecord(value) && Object.hasOwn(value, "text") && typeof value["text"] === "string"
    ? value["text"]
    : undefined;
}

export function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

export const IMAGE_FALLBACK_LABEL: string = "Image without description";

function nonBlankText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const text = value.trim();
  return text === "" ? undefined : text;
}

/**
 * Uses only author-provided descriptions. The neutral fallback identifies the
 * media type without guessing what an unavailable or malformed image depicts.
 */
export function imageAccessibleName(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const type = discriminator(value);
  if (type === undefined) {
    return undefined;
  }
  const hasOwnAltText = Object.hasOwn(value, "alt_text");
  const hasOwnImageSource =
    Object.hasOwn(value, "image_url") ||
    Object.hasOwn(value, "slack_file") ||
    Object.hasOwn(value, "thumbnail_url");
  const hasImageShape =
    type === "image" || type === "video" || (hasOwnAltText && hasOwnImageSource);
  if (!hasImageShape) {
    return undefined;
  }
  const altText = hasOwnAltText ? nonBlankText(value["alt_text"]) : undefined;
  if (altText !== undefined) {
    return altText;
  }
  const title: unknown = Object.hasOwn(value, "title") ? value["title"] : undefined;
  const titleText = nonBlankText(typeof title === "string" ? title : textObjectText(title));
  return titleText ?? IMAGE_FALLBACK_LABEL;
}

export function fallbackLabel(value: unknown, category: string): string {
  if (!isRecord(value)) {
    return `Unsupported ${category}`;
  }
  for (const key of ["alt_text", "text", "label", "name", "id", "url"] as const) {
    if (!Object.hasOwn(value, key)) {
      continue;
    }
    const candidate = nonBlankText(value[key]);
    if (candidate !== undefined) {
      return candidate;
    }
  }
  const type = discriminator(value);
  return type === undefined ? `Unsupported ${category}` : `Unsupported ${category}: ${type}`;
}
