import {
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationError,
  cloneOperationError,
} from "../errors.js";
import type { OperationContext, OperationOptions } from "../types.js";

export interface OperationScope {
  readonly context: OperationContext;
  race<T>(promise: Promise<T>): Promise<T>;
  cleanup(): void;
}

export function createOperationScope(options: OperationOptions, stage: string): OperationScope {
  validateOperationOptions(options);
  const controller = new AbortController();
  const abortFromCaller = (): void => {
    const reason = options.signal?.reason;
    controller.abort(
      reason instanceof OperationError
        ? cloneOperationError(reason, stage)
        : new OperationAbortedError(stage, { cause: reason }),
    );
  };
  if (options.signal?.aborted === true) {
    abortFromCaller();
  } else {
    options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  const deadlineMs = options.timeoutMs === undefined ? undefined : Date.now() + options.timeoutMs;
  const timeout =
    options.timeoutMs === undefined
      ? undefined
      : setTimeout(() => {
          controller.abort(new OperationDeadlineExceededError(stage));
        }, options.timeoutMs);
  const context: OperationContext = Object.freeze({
    signal: controller.signal,
    deadlineMs,
  });
  return {
    context,
    race: <T>(promise: Promise<T>): Promise<T> => raceWithContext(promise, context),
    cleanup: (): void => {
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }
      options.signal?.removeEventListener("abort", abortFromCaller);
    },
  };
}

export function throwIfOperationEnded(context: OperationContext, stage: string): void {
  if (context.signal?.aborted === true) {
    const reason = context.signal.reason;
    throw reason instanceof OperationError
      ? reason
      : new OperationAbortedError(stage, { cause: reason });
  }
  if (context.deadlineMs !== undefined && Date.now() >= context.deadlineMs) {
    throw new OperationDeadlineExceededError(stage);
  }
}

function raceWithContext<T>(promise: Promise<T>, context: OperationContext): Promise<T> {
  const signal = context.signal;
  if (signal?.aborted === true) {
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    void promise.then(
      (value) => {
        signal?.removeEventListener("abort", onAbort);
        resolve(value);
        return undefined;
      },
      (error: unknown) => {
        signal?.removeEventListener("abort", onAbort);
        reject(error);
        return undefined;
      },
    );
  });
}

function validateOperationOptions(options: OperationOptions): void {
  if (
    options.signal !== undefined &&
    (typeof options.signal !== "object" ||
      options.signal === null ||
      typeof options.signal.addEventListener !== "function" ||
      typeof options.signal.removeEventListener !== "function")
  ) {
    throw new ConfigurationError("signal must be an AbortSignal", {
      code: "invalid_signal",
      stage: "configuration",
    });
  }
  if (
    options.timeoutMs !== undefined &&
    (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0)
  ) {
    throw new ConfigurationError("timeoutMs must be positive", {
      code: "invalid_timeout",
      stage: "configuration",
    });
  }
}
