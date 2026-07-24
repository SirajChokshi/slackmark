import { ConfigurationError } from "../errors.js";

export function snapshotRendererOptions<T extends object>(
  options: T,
  allowed: ReadonlyArray<string>,
  label: string,
): T {
  if (typeof options !== "object" || options === null || Array.isArray(options)) {
    throw invalidRendererOptions(`${label} options must be a plain object`);
  }
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  try {
    prototype = Object.getPrototypeOf(options);
    keys = Object.keys(options);
  } catch (cause) {
    throw invalidRendererOptions(`${label} options could not be inspected`, cause);
  }
  if (prototype !== Object.prototype && prototype !== null) {
    throw invalidRendererOptions(`${label} options must be a plain object`);
  }
  const allowedKeys = new Set(allowed);
  const snapshot: Record<string, unknown> = {};
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      throw invalidRendererOptions(`Unknown ${label} option: ${key}`);
    }
    try {
      snapshot[key] = Reflect.get(options, key);
    } catch (cause) {
      throw invalidRendererOptions(`${label}.${key} could not be read`, cause);
    }
  }
  return Object.freeze(snapshot) as T;
}

export function invalidRendererOptions(message: string, cause?: unknown): ConfigurationError {
  return new ConfigurationError(message, {
    code: "invalid_renderer_options",
    stage: "configuration",
    cause,
  });
}
