export type UnknownRecord = Readonly<Record<string, unknown>>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function discriminator(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return typeof value["type"] === "string" ? value["type"] : undefined;
}

export function blockIdentifier(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return typeof value["block_id"] === "string" ? value["block_id"] : undefined;
}

export function blockKey(value: unknown, index: number): string {
  const identifier = blockIdentifier(value);
  return identifier === undefined
    ? `index:${String(index)}:${discriminator(value) ?? "unknown"}`
    : `id:${identifier}`;
}

export function textObjectText(value: unknown): string | undefined {
  return isRecord(value) && typeof value["text"] === "string" ? value["text"] : undefined;
}

export function fallbackLabel(value: unknown, category: string): string {
  if (!isRecord(value)) {
    return `Unsupported ${category}`;
  }
  for (const key of ["text", "label", "name", "id", "url"] as const) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.length > 0) {
      return candidate;
    }
  }
  const type = discriminator(value);
  return type === undefined ? `Unsupported ${category}` : `Unsupported ${category}: ${type}`;
}
