import {
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationShutdownError,
  cloneOperationError,
  isOperationError,
  type OperationContext,
  type OperationError,
  type OperationOptions,
} from "slackmark";

export class OperationScope {
  readonly context: OperationContext;
  private readonly parentSignal: AbortSignal | undefined;
  private readonly controller: AbortController;
  private readonly abortFromParent: () => void;
  private readonly deadlineTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(context: OperationContext, stage: string) {
    this.parentSignal = context.signal;
    this.controller = new AbortController();
    this.abortFromParent = (): void => {
      const reason = this.parentSignal?.reason;
      this.controller.abort(
        isOperationError(reason)
          ? cloneOperationError(reason, stage)
          : new OperationAbortedError(stage, { cause: reason }),
      );
    };
    if (this.parentSignal?.aborted === true) {
      this.abortFromParent();
    } else {
      this.parentSignal?.addEventListener("abort", this.abortFromParent, {
        once: true,
      });
    }
    if (context.deadlineMs === undefined) {
      this.deadlineTimer = undefined;
    } else if (context.deadlineMs <= Date.now()) {
      this.deadlineTimer = undefined;
      this.controller.abort(new OperationDeadlineExceededError(stage));
    } else {
      this.deadlineTimer = setTimeout(() => {
        this.controller.abort(new OperationDeadlineExceededError(stage));
      }, context.deadlineMs - Date.now());
    }
    this.context = Object.freeze({
      signal: this.controller.signal,
      deadlineMs: context.deadlineMs,
    });
  }

  abortForShutdown(stage: string): void {
    this.controller.abort(new OperationShutdownError(stage));
  }

  abort(reason: unknown): void {
    this.controller.abort(reason);
  }

  race<T>(promise: Promise<T>): Promise<T> {
    return raceWithContext(promise, this.context);
  }

  cleanup(): void {
    if (this.deadlineTimer !== undefined) {
      clearTimeout(this.deadlineTimer);
    }
    this.parentSignal?.removeEventListener("abort", this.abortFromParent);
  }
}

export function createOperationScope(
  options: OperationOptions = {},
  stage: string,
): OperationScope {
  validateOperationOptions(options);
  return new OperationScope(
    {
      signal: options.signal,
      deadlineMs: options.timeoutMs === undefined ? undefined : Date.now() + options.timeoutMs,
    },
    stage,
  );
}

export function raceWithContext<T>(promise: Promise<T>, context: OperationContext): Promise<T> {
  const signal = context.signal;
  if (signal?.aborted === true) {
    return Promise.reject(signal.reason ?? new OperationAbortedError("operation"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.reason ?? new OperationAbortedError("operation"));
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

export function operationReason(signal: AbortSignal): OperationError {
  return isOperationError(signal.reason)
    ? signal.reason
    : new OperationAbortedError("operation", { cause: signal.reason });
}

function validateOperationOptions(options: OperationOptions): void {
  if (!isPlainObject(options)) {
    throw new ConfigurationError("Operation options must be a plain object", {
      code: "invalid_operation_options",
      stage: "configuration",
    });
  }
  for (const key of Object.keys(options)) {
    if (key !== "signal" && key !== "timeoutMs") {
      throw new ConfigurationError(`Unknown operation option: ${key}`, {
        code: "invalid_operation_options",
        stage: "configuration",
      });
    }
  }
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

export function isPlainObject(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
