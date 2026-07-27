/**
 * Registry-keyed marker, not a module-local symbol.
 *
 * The package ships an ESM build and a CJS build, and a consumer can end up loading
 * both — a server path resolving `dist/index.cjs` while the client bundle resolves
 * `dist/index.js` is ordinary in a React framework, and duplicate installs do the same.
 * Each copy carries its own {@link BlockKitInvariantError}, so `instanceof` is false for
 * an error that crosses between them. `Symbol.for` keys are shared by every copy, which
 * is what makes {@link isBlockKitInvariantError} reliable. Prefer the guard to
 * `instanceof`.
 */
const BLOCK_KIT_INVARIANT_ERROR_BRAND = Symbol.for("slackmark.error.blockKitInvariant");

export type BlockKitInvariantCode =
  | "invalid_json"
  | "invalid_type"
  | "missing_field"
  | "invalid_value"
  | "limit_exceeded"
  | "surface_mismatch"
  | "duplicate_id"
  | "unsupported_block"
  | "unsupported_element";

export interface BlockKitInvariantDetails {
  readonly code: BlockKitInvariantCode;
  readonly path: string;
}

export class BlockKitInvariantError extends Error {
  static {
    Object.defineProperty(this.prototype, BLOCK_KIT_INVARIANT_ERROR_BRAND, {
      configurable: false,
      enumerable: false,
      value: true,
      writable: false,
    });
  }

  readonly code: BlockKitInvariantCode;
  readonly path: string;
  override readonly name: string;

  constructor(message: string, details: BlockKitInvariantDetails) {
    super(`${details.path}: ${message}`);
    this.code = details.code;
    this.path = details.path;
    this.name = "BlockKitInvariantError";
  }
}

/**
 * Identifies a {@link BlockKitInvariantError} from any copy of this package, including
 * one thrown by a build the caller did not load. Use this rather than `instanceof`.
 */
export function isBlockKitInvariantError(value: unknown): value is BlockKitInvariantError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  try {
    return Reflect.get(value, BLOCK_KIT_INVARIANT_ERROR_BRAND) === true;
  } catch {
    // A hostile getter must not escape the guard.
    return false;
  }
}
