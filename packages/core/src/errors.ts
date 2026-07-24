/**
 * Programmer/configuration error thrown only from the composition root.
 */
export interface ConfigurationErrorOptions {
  readonly code?: string | undefined;
  readonly stage?: string | undefined;
  readonly cause?: unknown;
}

export class ConfigurationError extends Error {
  override readonly name: string;
  readonly code: string;
  readonly stage: string | undefined;
  readonly retryable: false;

  constructor(message: string, options: ConfigurationErrorOptions = {}) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ConfigurationError";
    this.code = options.code ?? "invalid_configuration";
    this.stage = options.stage;
    this.retryable = false;
  }
}

export const OperationErrorCode = {
  Aborted: "operation_aborted",
  DeadlineExceeded: "operation_deadline_exceeded",
  Shutdown: "operation_shutdown",
} as const;

export type OperationErrorCode = (typeof OperationErrorCode)[keyof typeof OperationErrorCode];

export interface OperationErrorOptions {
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
