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
