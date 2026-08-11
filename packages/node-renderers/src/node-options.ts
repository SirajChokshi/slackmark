import { ConfigurationError } from "slackmark";

export function snapshotNodeOptions<T extends object>(
  options: T,
  allowed: ReadonlyArray<string>,
  label: string,
): T {
  if (!isPlainNodeObject(options)) {
    throw invalidNodeOptions(`${label} options must be a plain object`);
  }
  const allowedKeys = new Set(allowed);
  const snapshot: Record<string, unknown> = {};
  let keys: ReadonlyArray<string>;
  try {
    keys = Object.keys(options);
  } catch (cause) {
    throw invalidNodeOptions(`${label} options could not be inspected`, cause);
  }
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      throw invalidNodeOptions(`Unknown ${label} option: ${key}`);
    }
    try {
      snapshot[key] = Reflect.get(options, key);
    } catch (cause) {
      throw invalidNodeOptions(`${label}.${key} could not be read`, cause);
    }
  }
  return Object.freeze(snapshot) as T;
}

export function snapshotOpenNodeOptions<T extends object>(options: T, label: string): T {
  let keys: ReadonlyArray<string>;
  try {
    keys = Object.keys(options);
  } catch (cause) {
    throw invalidNodeOptions(`${label} could not be inspected`, cause);
  }
  return snapshotNodeOptions(options, keys, label);
}

export function assertNodeMethod(collaborator: unknown, method: string, label: string): void {
  try {
    if (
      (typeof collaborator !== "object" && typeof collaborator !== "function") ||
      collaborator === null ||
      typeof Reflect.get(collaborator, method) !== "function"
    ) {
      throw new TypeError(`${method} must be a function`);
    }
  } catch (cause) {
    throw invalidNodeOptions(`${label} collaborator is invalid`, cause);
  }
}

export function invalidNodeOptions(message: string, cause?: unknown): ConfigurationError {
  return new ConfigurationError(message, {
    code: "invalid_node_configuration",
    stage: "configuration",
    cause,
  });
}

export function validatePositiveNodeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw invalidNodeOptions(`${name} must be a positive integer`);
  }
}

export function validateNonNegativeNodeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw invalidNodeOptions(`${name} must be a non-negative integer`);
  }
}

export function validatePositiveNodeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw invalidNodeOptions(`${name} must be positive`);
  }
}

export function isPlainObject(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isPlainNodeObject(value: unknown): boolean {
  try {
    return isPlainObject(value);
  } catch {
    return false;
  }
}
