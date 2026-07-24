import {
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationError,
  OperationShutdownError,
  type OperationControl,
} from "slackmark";

export class OperationScope {
  readonly control: OperationControl;
  private readonly callerSignal: AbortSignal | undefined;
  private readonly controller: AbortController;
  private readonly abortFromCaller: () => void;
  private readonly deadlineTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(control: OperationControl, stage: string) {
    validateOperationControl(control);
    this.callerSignal = control.signal;
    this.controller = new AbortController();
    this.abortFromCaller = (): void => {
      const reason = this.callerSignal?.reason;
      this.controller.abort(
        reason instanceof OperationError
          ? reason
          : new OperationAbortedError(stage, { cause: reason }),
      );
    };
    if (this.callerSignal?.aborted === true) {
      this.abortFromCaller();
    } else {
      this.callerSignal?.addEventListener("abort", this.abortFromCaller, { once: true });
    }
    if (control.deadlineMs === undefined) {
      this.deadlineTimer = undefined;
    } else if (control.deadlineMs <= Date.now()) {
      this.deadlineTimer = undefined;
      this.controller.abort(new OperationDeadlineExceededError(stage));
    } else {
      this.deadlineTimer = setTimeout(() => {
        this.controller.abort(new OperationDeadlineExceededError(stage));
      }, control.deadlineMs - Date.now());
    }
    this.control = Object.freeze({
      signal: this.controller.signal,
      deadlineMs: control.deadlineMs,
    });
  }

  abortForShutdown(stage: string): void {
    this.controller.abort(new OperationShutdownError(stage));
  }

  race<T>(promise: Promise<T>): Promise<T> {
    return raceWithControl(promise, this.control);
  }

  cleanup(): void {
    if (this.deadlineTimer !== undefined) {
      clearTimeout(this.deadlineTimer);
    }
    this.callerSignal?.removeEventListener("abort", this.abortFromCaller);
  }
}

export function raceWithControl<T>(promise: Promise<T>, control: OperationControl): Promise<T> {
  const signal = control.signal;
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
  return signal.reason instanceof OperationError
    ? signal.reason
    : new OperationAbortedError("operation", { cause: signal.reason });
}

export function validateOperationControl(control: OperationControl): void {
  if (typeof control !== "object" || control === null || Array.isArray(control)) {
    throw new ConfigurationError("OperationControl must be a plain object", {
      code: "invalid_operation_control",
      stage: "configuration",
    });
  }
  if (!("signal" in control) || !("deadlineMs" in control)) {
    throw new ConfigurationError(
      "OperationControl must include signal and deadlineMs (use undefined explicitly)",
      {
        code: "invalid_operation_control",
        stage: "configuration",
      },
    );
  }
  if (
    control.signal !== undefined &&
    (typeof control.signal !== "object" ||
      control.signal === null ||
      typeof control.signal.addEventListener !== "function")
  ) {
    throw new ConfigurationError("OperationControl.signal must be an AbortSignal or undefined", {
      code: "invalid_operation_control",
      stage: "configuration",
    });
  }
  if (
    control.deadlineMs !== undefined &&
    (!Number.isFinite(control.deadlineMs) || control.deadlineMs <= 0)
  ) {
    throw new ConfigurationError("OperationControl.deadlineMs must be an absolute timestamp", {
      code: "invalid_operation_control",
      stage: "configuration",
    });
  }
}
