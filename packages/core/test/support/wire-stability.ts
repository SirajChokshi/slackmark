const MESSAGE_TEXT_MAX_CHARS = 40_000;

type JsonRecord = Readonly<Record<string, unknown>>;

/**
 * Independent universal JSON-wire checks used only by tests.
 *
 * Object properties whose value is `undefined` are intentionally ignored: emitted block factories
 * use explicit undefined optionals for stable object shapes. Production validation separately
 * proves that every such property name belongs to the selected Block Kit shape.
 */
export function assertJsonWireStable(blocks: unknown, text: unknown): void {
  if (typeof text !== "string" || text.length === 0 || text.length > MESSAGE_TEXT_MAX_CHARS) {
    fail("$.text", "must be a non-empty string of at most 40000 characters");
  }
  assertJsonValue(blocks, "$.blocks", false, new Set<object>());

  let wire: unknown;
  try {
    const serialized = JSON.stringify(blocks);
    if (serialized === undefined) {
      fail("$.blocks", "must serialize to JSON");
    }
    wire = JSON.parse(serialized) as unknown;
  } catch {
    return fail("$.blocks", "must survive JSON serialization");
  }
  assertEquivalent(blocks, wire, "$.blocks");
}

function assertJsonValue(
  value: unknown,
  path: string,
  allowUndefined: boolean,
  active: Set<object>,
): void {
  if (value === undefined && allowUndefined) {
    return;
  }
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      fail(path, "numbers must be finite and not negative zero");
    }
    return;
  }
  if (typeof value !== "object") {
    fail(path, "must contain only JSON values");
  }
  if (active.has(value)) {
    fail(path, "must not contain cycles");
  }
  active.add(value);
  try {
    if (Array.isArray(value)) {
      if (
        Object.keys(value).length !== value.length ||
        Array.from({ length: value.length }, (_unused, index) => index).some(
          (index) => !Object.hasOwn(value, index),
        )
      ) {
        fail(path, "arrays must be dense and have no extra properties");
      }
      value.forEach((item, index) =>
        assertJsonValue(item, `${path}[${String(index)}]`, false, active),
      );
      return;
    }

    const prototype = Reflect.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      fail(path, "objects must have a plain prototype");
    }
    if (Object.getOwnPropertySymbols(value).length > 0) {
      fail(path, "symbol properties are not JSON values");
    }
    for (const key of Object.keys(value)) {
      const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !("value" in descriptor)) {
        fail(`${path}.${key}`, "accessors are not JSON values");
      }
      if (key === "toJSON") {
        fail(`${path}.${key}`, "custom JSON serialization is not allowed");
      }
      assertJsonValue(descriptor.value, `${path}.${key}`, true, active);
    }
  } finally {
    active.delete(value);
  }
}

function assertEquivalent(original: unknown, wire: unknown, path: string): void {
  if (original === undefined) {
    return;
  }
  if (original === null || typeof original !== "object") {
    if (!Object.is(original, wire)) {
      fail(path, "changed during JSON serialization");
    }
    return;
  }
  if (Array.isArray(original)) {
    if (!Array.isArray(wire) || wire.length !== original.length) {
      fail(path, "changed array shape during JSON serialization");
    }
    original.forEach((item, index) =>
      assertEquivalent(item, wire[index], `${path}[${String(index)}]`),
    );
    return;
  }

  const wireRecord = record(wire, path);
  const originalRecord = original as JsonRecord;
  const expectedKeys = Object.keys(originalRecord).filter(
    (key) => originalRecord[key] !== undefined,
  );
  if (
    expectedKeys.length !== Object.keys(wireRecord).length ||
    expectedKeys.some((key) => !Object.hasOwn(wireRecord, key))
  ) {
    fail(path, "changed object shape during JSON serialization");
  }
  for (const key of expectedKeys) {
    assertEquivalent(originalRecord[key], wireRecord[key], `${path}.${key}`);
  }
}

function record(value: unknown, path: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(path, "must remain an object after JSON serialization");
  }
  return value as JsonRecord;
}

function fail(path: string, message: string): never {
  throw new Error(`JSON wire stability: ${path}: ${message}`);
}
