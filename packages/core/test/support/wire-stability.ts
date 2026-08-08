const MESSAGE_TEXT_MAX_CHARS = 40_000;

/**
 * Test-only JSON oracle, deliberately independent from production validation.
 * Undefined object optionals are allowed because built-in factories use them
 * for stable object shapes; array holes and undefined entries are not.
 */
export function assertJsonWireStable(blocks: unknown, text: unknown): void {
  if (typeof text !== "string" || text.length === 0 || text.length > MESSAGE_TEXT_MAX_CHARS) {
    fail("$.text", "must be non-empty and at most 40000 characters");
  }

  try {
    const encoded = JSON.stringify(blocks, rejectLossyJson);
    if (encoded === undefined || encoded !== JSON.stringify(JSON.parse(encoded) as unknown)) {
      fail("$.blocks", "must survive a canonical JSON round trip");
    }
  } catch {
    fail("$.blocks", "must survive JSON serialization");
  }
}

function rejectLossyJson(
  this: unknown,
  _key: string,
  value: unknown,
): unknown {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      fail("$.blocks", "numbers must be finite and not negative zero");
    }
  } else if (
    typeof value === "bigint" ||
    typeof value === "function" ||
    typeof value === "symbol" ||
    (value === undefined && Array.isArray(this))
  ) {
    fail("$.blocks", "arrays and properties must contain JSON values");
  }
  return value;
}

function fail(path: string, message: string): never {
  throw new Error(`JSON wire stability: ${path}: ${message}`);
}
