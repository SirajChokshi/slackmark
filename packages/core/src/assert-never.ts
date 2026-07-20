/**
 * Exhaustiveness helper for discriminated unions.
 */
export function assertNever(value: never, message?: string): never {
  const detail = message ?? "Unexpected value";
  throw new Error(`${detail}: ${JSON.stringify(value)}`);
}
