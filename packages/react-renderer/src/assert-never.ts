export function assertNever(value: never): never {
  throw new TypeError(`Unreachable value: ${JSON.stringify(value)}`);
}
