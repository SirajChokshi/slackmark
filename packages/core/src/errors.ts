import type { UploadReceipt } from "./receipts.js";

/**
 * Registry-keyed markers, not module-local symbols.
 *
 * Each published entry (`slackmark`, `slackmark/renderers`, `slackmark/slack`) is bundled
 * without code splitting, so every entry carries its own copy of these classes and
 * `instanceof` is false for an error that crosses an entry boundary. `Symbol.for` keys are
 * shared by every copy, which is what makes the exported guards below reliable. Prefer
 * those guards to `instanceof` for any error that can cross an entry.
 */
const RECEIPT_SNAPSHOT_LOCK = Symbol.for("slackmark.receiptSnapshotLock");
const OPERATION_ERROR_CARRIER = Symbol.for("slackmark.operationErrorCarrier");
const CONFIGURATION_ERROR_BRAND = Symbol.for("slackmark.error.configuration");
const GFM_TABLE_COMPLEXITY_ERROR_BRAND = Symbol.for("slackmark.error.gfmTableParseComplexity");
const OPERATION_ERROR_BRAND = Symbol.for("slackmark.error.operation");

/**
 * Marks a class prototype so instances from any bundled copy answer to one identity.
 * Subclasses inherit the brand, and instances carry no extra own property.
 */
export function brandErrorPrototype(prototype: object, brand: symbol): void {
  Object.defineProperty(prototype, brand, {
    configurable: false,
    enumerable: false,
    value: true,
    writable: false,
  });
}

/**
 * Reads a brand without trusting the value: a hostile getter must not escape a guard.
 */
export function hasErrorBrand(value: unknown, brand: symbol): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  try {
    return Reflect.get(value, brand) === true;
  } catch {
    return false;
  }
}

/**
 * Programmer/configuration error thrown only from the composition root.
 */
export interface ConfigurationErrorOptions {
  readonly code?: string | undefined;
  readonly stage?: string | undefined;
  readonly receipts?: ReadonlyArray<UploadReceipt> | undefined;
  readonly settledReceipts?: Promise<ReadonlyArray<UploadReceipt>> | undefined;
  readonly cause?: unknown;
}

export class ConfigurationError extends Error {
  static {
    brandErrorPrototype(this.prototype, CONFIGURATION_ERROR_BRAND);
  }

  override readonly name: string;
  readonly code: string;
  readonly stage: string | undefined;
  readonly retryable: false;
  readonly receipts: ReadonlyArray<UploadReceipt>;
  readonly settledReceipts: Promise<ReadonlyArray<UploadReceipt>>;

  constructor(message: string, options: ConfigurationErrorOptions = {}) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ConfigurationError";
    this.code = options.code ?? "invalid_configuration";
    this.stage = options.stage;
    this.retryable = false;
    this.receipts = freezeReceipts(options.receipts ?? []);
    this.settledReceipts = options.settledReceipts ?? Promise.resolve(this.receipts);
  }
}

export type GfmTableComplexityKind = "columns" | "cells";

/**
 * Explicit refusal to parse a GFM table shape that would trigger superlinear
 * work upstream. `convert()` catches this and emits a source-preserving fallback;
 * direct parser callers retain their input and can inspect these bounded fields.
 */
export class GfmTableParseComplexityError extends Error {
  static {
    brandErrorPrototype(this.prototype, GFM_TABLE_COMPLEXITY_ERROR_BRAND);
  }

  override readonly name: string;
  readonly code: "gfm_table_parse_budget_exceeded";
  readonly stage: "parse";
  readonly retryable: false;
  readonly kind: GfmTableComplexityKind;
  readonly line: number;
  readonly observed: number;
  readonly limit: number;

  constructor(kind: GfmTableComplexityKind, line: number, observed: number, limit: number) {
    super(
      `GFM table exceeds parser safety limit of ${String(limit)} ${kind} at line ${String(line)} (observed ${String(observed)})`,
    );
    this.name = "GfmTableParseComplexityError";
    this.code = "gfm_table_parse_budget_exceeded";
    this.stage = "parse";
    this.retryable = false;
    this.kind = kind;
    this.line = line;
    this.observed = observed;
    this.limit = limit;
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
  readonly settledReceipts?: Promise<ReadonlyArray<UploadReceipt>> | undefined;
  readonly cause?: unknown;
}

/**
 * Operational control-flow error. These failures are never degradations.
 */
export class OperationError extends Error {
  static {
    brandErrorPrototype(this.prototype, OPERATION_ERROR_BRAND);
  }

  override readonly name: string;
  readonly code: OperationErrorCode;
  readonly stage: string;
  readonly retryable: boolean;
  readonly receipts: ReadonlyArray<UploadReceipt>;
  readonly settledReceipts: Promise<ReadonlyArray<UploadReceipt>>;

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
    this.settledReceipts = options.settledReceipts ?? Promise.resolve(this.receipts);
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

/**
 * Identifies a {@link ConfigurationError} from any entry of this package.
 *
 * Use this instead of `instanceof` when the error may have been thrown by a different
 * entry — for example a `ConfigurationError` from `slackmark/renderers` caught by code
 * that imported the class from `slackmark`.
 */
export function isConfigurationError(value: unknown): value is ConfigurationError {
  return hasErrorBrand(value, CONFIGURATION_ERROR_BRAND);
}

/**
 * Identifies a {@link GfmTableParseComplexityError} from any package entry.
 */
export function isGfmTableParseComplexityError(
  value: unknown,
): value is GfmTableParseComplexityError {
  return hasErrorBrand(value, GFM_TABLE_COMPLEXITY_ERROR_BRAND);
}

/**
 * Identifies an {@link OperationError} — abort, deadline, or shutdown — from any entry of
 * this package, including its subclasses.
 *
 * Use this instead of `instanceof` when the error may have been thrown by a different
 * entry — for example an abort raised inside `FetchSlackUploader` from `slackmark/slack`
 * caught by code that imported the class from `slackmark`. Narrow further with `code`
 * against {@link OperationErrorCode} rather than testing a subclass with `instanceof`.
 */
export function isOperationError(value: unknown): value is OperationError {
  return hasErrorBrand(value, OPERATION_ERROR_BRAND);
}

export function cloneOperationError(error: OperationError, fallbackStage: string): OperationError {
  const stage = error.stage.length > 0 ? error.stage : fallbackStage;
  const options: OperationErrorOptions = {
    cause: error,
    receipts: error.receipts,
    settledReceipts: error.settledReceipts,
  };
  let cloned: OperationError;
  switch (error.code) {
    case OperationErrorCode.Aborted:
      cloned = new OperationAbortedError(stage, options);
      break;
    case OperationErrorCode.DeadlineExceeded:
      cloned = new OperationDeadlineExceededError(stage, options);
      break;
    case OperationErrorCode.Shutdown:
      cloned = new OperationShutdownError(stage, options);
      break;
  }
  Reflect.defineProperty(cloned, OPERATION_ERROR_CARRIER, {
    configurable: false,
    enumerable: false,
    value: true,
    writable: false,
  });
  return cloned;
}

export function isOperationErrorCarrier(error: OperationError): boolean {
  return Reflect.get(error, OPERATION_ERROR_CARRIER) === true;
}

export function cloneConfigurationError(error: ConfigurationError): ConfigurationError {
  return new ConfigurationError(error.message, {
    code: error.code,
    stage: error.stage,
    cause: error,
    receipts: error.receipts,
    settledReceipts: error.settledReceipts,
  });
}

export function attachReceipts(
  error: unknown,
  receipts: ReadonlyArray<UploadReceipt>,
  settledReceipts?: Promise<ReadonlyArray<UploadReceipt>>,
): unknown {
  if (!(error instanceof Error)) {
    return error;
  }
  try {
    if (Reflect.get(error, RECEIPT_SNAPSHOT_LOCK) === true) {
      return error;
    }
  } catch {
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
  let existingSettled: Promise<unknown> | undefined;
  try {
    const candidate = Reflect.get(error, "settledReceipts");
    if (isPromise(candidate)) {
      existingSettled = candidate;
    }
  } catch {
    existingSettled = undefined;
  }
  Reflect.defineProperty(error, "receipts", {
    configurable: true,
    enumerable: true,
    value: freezeReceipts(mergeReceipts(existing, receipts)),
    writable: false,
  });
  if (settledReceipts !== undefined) {
    const finalReceipts = freezeMergedSettledReceipts(
      existingSettled,
      settledReceipts,
      existing,
      receipts,
    );
    Reflect.defineProperty(error, "settledReceipts", {
      configurable: true,
      enumerable: true,
      value: finalReceipts,
      writable: false,
    });
  }
  return error;
}

export function lockReceiptSnapshot(error: unknown): unknown {
  if (error instanceof Error) {
    Reflect.defineProperty(error, RECEIPT_SNAPSHOT_LOCK, {
      configurable: false,
      enumerable: false,
      value: true,
      writable: false,
    });
  }
  return error;
}

async function freezeMergedSettledReceipts(
  existingSettled: Promise<unknown> | undefined,
  incomingSettled: Promise<unknown>,
  existingFallback: ReadonlyArray<UploadReceipt>,
  incomingFallback: ReadonlyArray<UploadReceipt>,
): Promise<ReadonlyArray<UploadReceipt>> {
  const [sourceSettled, conversionSettled] = await Promise.all([
    existingSettled === undefined
      ? Promise.resolve(freezeReceipts(existingFallback))
      : freezeSettledReceipts(existingSettled, existingFallback),
    freezeSettledReceipts(incomingSettled, incomingFallback),
  ]);
  // The conversion already includes the source's prompt receipts. Append only
  // receipts learned at source settlement, retaining their source sequence.
  return freezeReceipts([
    ...mergeReceipts(existingFallback, conversionSettled),
    ...settledReceiptDelta(sourceSettled, existingFallback),
  ]);
}

async function freezeSettledReceipts(
  settledReceipts: Promise<unknown>,
  fallback: ReadonlyArray<UploadReceipt>,
): Promise<ReadonlyArray<UploadReceipt>> {
  try {
    const receipts = await settledReceipts;
    return Array.isArray(receipts)
      ? freezeReceipts(receipts.filter(isUploadReceipt))
      : freezeReceipts(fallback);
  } catch {
    return freezeReceipts(fallback);
  }
}

function mergeReceipts(
  existing: ReadonlyArray<UploadReceipt>,
  incoming: ReadonlyArray<UploadReceipt>,
): ReadonlyArray<UploadReceipt> {
  const existingGroups = groupReceipts(existing);
  const incomingGroups = groupReceipts(incoming);
  const merged: UploadReceipt[] = [...incoming];
  for (const [key, values] of existingGroups) {
    const overlap = incomingGroups.get(key)?.length ?? 0;
    if (values.length > overlap) {
      merged.push(...values.slice(overlap));
    }
  }
  return merged;
}

function settledReceiptDelta(
  settled: ReadonlyArray<UploadReceipt>,
  prompt: ReadonlyArray<UploadReceipt>,
): ReadonlyArray<UploadReceipt> {
  const remainingPrompt = new Map<string, number>();
  for (const receipt of prompt) {
    const key = receiptKey(receipt);
    remainingPrompt.set(key, (remainingPrompt.get(key) ?? 0) + 1);
  }
  const delta: UploadReceipt[] = [];
  for (const receipt of settled) {
    const key = receiptKey(receipt);
    const remaining = remainingPrompt.get(key) ?? 0;
    if (remaining > 0) {
      remainingPrompt.set(key, remaining - 1);
    } else {
      delta.push(receipt);
    }
  }
  return delta;
}

function groupReceipts(
  receipts: ReadonlyArray<UploadReceipt>,
): ReadonlyMap<string, ReadonlyArray<UploadReceipt>> {
  const grouped = new Map<string, UploadReceipt[]>();
  for (const receipt of receipts) {
    const key = receiptKey(receipt);
    const values = grouped.get(key);
    if (values === undefined) {
      grouped.set(key, [receipt]);
    } else {
      values.push(receipt);
    }
  }
  return grouped;
}

function receiptKey(receipt: UploadReceipt): string {
  return [
    receipt.provider,
    receipt.phase,
    receipt.fileId ?? "",
    String(receipt.shared),
    receipt.processing,
    String(receipt.status ?? ""),
    String(receipt.retryAfterMs ?? ""),
    receipt.providerCode ?? "",
    receipt.retrySafety,
  ].join("\u0000");
}

function freezeReceipts(receipts: ReadonlyArray<UploadReceipt>): ReadonlyArray<UploadReceipt> {
  return Object.freeze(receipts.map((receipt) => Object.freeze({ ...receipt })));
}

function isUploadReceipt(value: unknown): value is UploadReceipt {
  return typeof value === "object" && value !== null && Reflect.get(value, "kind") === "upload";
}

function isPromise(value: unknown): value is Promise<unknown> {
  return value instanceof Promise;
}
