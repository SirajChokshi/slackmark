import type { UploadReceipt } from "./receipts.js";

/**
 * Programmer/configuration error thrown only from the composition root.
 */
export interface ConfigurationErrorOptions {
  readonly code?: string | undefined;
  readonly stage?: string | undefined;
  readonly receipts?: ReadonlyArray<UploadReceipt> | undefined;
  readonly cause?: unknown;
}

export class ConfigurationError extends Error {
  override readonly name: string;
  readonly code: string;
  readonly stage: string | undefined;
  readonly retryable: false;
  readonly receipts: ReadonlyArray<UploadReceipt>;

  constructor(message: string, options: ConfigurationErrorOptions = {}) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ConfigurationError";
    this.code = options.code ?? "invalid_configuration";
    this.stage = options.stage;
    this.retryable = false;
    this.receipts = freezeReceipts(options.receipts ?? []);
  }
}

export const OperationErrorCode = {
  Aborted: "operation_aborted",
  DeadlineExceeded: "operation_deadline_exceeded",
  Shutdown: "operation_shutdown",
} as const;

export type OperationErrorCode = (typeof OperationErrorCode)[keyof typeof OperationErrorCode];

export interface OperationErrorOptions {
  readonly receipts?: ReadonlyArray<UploadReceipt> | undefined;
  readonly cause?: unknown;
}

/**
 * Operational control-flow error. These failures are never degradations.
 */
export class OperationError extends Error {
  override readonly name: string;
  readonly code: OperationErrorCode;
  readonly stage: string;
  readonly retryable: boolean;
  readonly receipts: ReadonlyArray<UploadReceipt>;

  constructor(
    message: string,
    code: OperationErrorCode,
    stage: string,
    retryable: boolean,
    options: OperationErrorOptions = {},
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "OperationError";
    this.code = code;
    this.stage = stage;
    this.retryable = retryable;
    this.receipts = freezeReceipts(options.receipts ?? []);
  }
}

export class OperationAbortedError extends OperationError {
  override readonly name: string;

  constructor(stage: string, options: OperationErrorOptions = {}) {
    super("Operation aborted by caller", OperationErrorCode.Aborted, stage, false, options);
    this.name = "OperationAbortedError";
  }
}

export class OperationDeadlineExceededError extends OperationError {
  override readonly name: string;

  constructor(stage: string, options: OperationErrorOptions = {}) {
    super("Operation deadline exceeded", OperationErrorCode.DeadlineExceeded, stage, true, options);
    this.name = "OperationDeadlineExceededError";
  }
}

export class OperationShutdownError extends OperationError {
  override readonly name: string;

  constructor(stage: string, options: OperationErrorOptions = {}) {
    super("Operation interrupted by shutdown", OperationErrorCode.Shutdown, stage, true, options);
    this.name = "OperationShutdownError";
  }
}

export function attachReceipts(error: unknown, receipts: ReadonlyArray<UploadReceipt>): unknown {
  if (!(error instanceof Error) || receipts.length === 0) {
    return error;
  }
  let existing: ReadonlyArray<UploadReceipt> = [];
  try {
    const candidate = Reflect.get(error, "receipts");
    if (Array.isArray(candidate)) {
      existing = candidate.filter(isUploadReceipt);
    }
  } catch {
    existing = [];
  }
  Reflect.defineProperty(error, "receipts", {
    configurable: true,
    enumerable: true,
    value: freezeReceipts(uniqueReceipts([...existing, ...receipts])),
    writable: false,
  });
  return error;
}

function uniqueReceipts(receipts: ReadonlyArray<UploadReceipt>): ReadonlyArray<UploadReceipt> {
  const unique = new Map<string, UploadReceipt>();
  for (const receipt of receipts) {
    const key = [receipt.provider, receipt.phase, receipt.fileId ?? ""].join("\u0000");
    unique.set(key, receipt);
  }
  return [...unique.values()];
}

function freezeReceipts(receipts: ReadonlyArray<UploadReceipt>): ReadonlyArray<UploadReceipt> {
  return Object.freeze(receipts.map((receipt) => Object.freeze({ ...receipt })));
}

function isUploadReceipt(value: unknown): value is UploadReceipt {
  return typeof value === "object" && value !== null && Reflect.get(value, "kind") === "upload";
}
