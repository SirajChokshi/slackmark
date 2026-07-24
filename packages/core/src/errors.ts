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

export class OperationAbortedError extends Error {
  override readonly name: string;
  readonly code: "operation_aborted";
  readonly stage: string;
  readonly retryable: true;

  constructor(stage: string, options: { readonly cause?: unknown } = {}) {
    super("Operation aborted", options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "OperationAbortedError";
    this.code = "operation_aborted";
    this.stage = stage;
    this.retryable = true;
  }
}
