import {
  OperationShutdownError,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
} from "slackmark";
import { SlackUploadError, SlackUploadStage } from "slackmark/slack";

import { OperationScope, operationReason, raceWithContext } from "./operation-control.js";
import type { CloseBehavior, WorkQueueStatus } from "./puppeteer-render-runtime.js";

export interface UploadSchedulerOptions {
  readonly concurrency: number;
  readonly maxQueueSize: number;
}

interface PendingUpload {
  start(): void;
  reject(error: unknown): void;
}

export class UploadScheduler {
  private readonly concurrency: number;
  private readonly maxQueueSize: number;
  private readonly pending: PendingUpload[];
  private readonly activeScopes: Set<OperationScope>;
  private readonly idleResolvers: Array<() => void>;
  private active: number;
  private retainedBytes: number;
  private closePromise: Promise<void> | undefined;
  private closeBehavior: CloseBehavior | undefined;
  private accepting: boolean;

  constructor(options: UploadSchedulerOptions) {
    this.concurrency = options.concurrency;
    this.maxQueueSize = options.maxQueueSize;
    this.pending = [];
    this.activeScopes = new Set();
    this.idleResolvers = [];
    this.active = 0;
    this.retainedBytes = 0;
    this.closePromise = undefined;
    this.closeBehavior = undefined;
    this.accepting = true;
    validatePositiveInteger(this.concurrency, "upload.concurrency");
    validateNonNegativeInteger(this.maxQueueSize, "upload.maxQueueSize");
  }

  schedule(
    uploader: SlackUploader,
    image: BytesImage,
    operation: OperationContext,
  ): ReturnType<SlackUploader["upload"]> {
    if (!this.accepting) {
      return Promise.reject(new OperationShutdownError("upload_admission"));
    }
    if (this.active >= this.concurrency && this.pending.length >= this.maxQueueSize) {
      return Promise.reject(queueError());
    }
    let scope: OperationScope;
    try {
      scope = new OperationScope(operation, "upload");
    } catch (error) {
      return Promise.reject(error);
    }
    this.retainedBytes += image.data.byteLength;
    return new Promise<Awaited<ReturnType<SlackUploader["upload"]>>>((resolve, reject) => {
      let pending: PendingUpload;
      const abortWhileQueued = (): void => {
        const index = this.pending.indexOf(pending);
        if (index >= 0) {
          this.pending.splice(index, 1);
          pending.reject(operationReason(requireSignal(scope.context)));
        }
      };
      pending = {
        start: (): void => {
          scope.context.signal?.removeEventListener("abort", abortWhileQueued);
          this.activeScopes.add(scope);
          this.startUnderlying(uploader, image, scope, resolve, reject);
        },
        reject: (error: unknown): void => {
          scope.context.signal?.removeEventListener("abort", abortWhileQueued);
          scope.cleanup();
          this.retainedBytes -= image.data.byteLength;
          reject(error);
        },
      };
      if (scope.context.signal?.aborted === true) {
        pending.reject(operationReason(requireSignal(scope.context)));
        return;
      }
      if (this.active < this.concurrency) {
        this.active += 1;
        pending.start();
        return;
      }
      scope.context.signal?.addEventListener("abort", abortWhileQueued, { once: true });
      this.pending.push(pending);
    });
  }

  close(operation: OperationContext, behavior: CloseBehavior = "cancel"): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    const closeScope = new OperationScope(operation, "upload_close");
    this.accepting = false;
    this.closeBehavior = behavior;
    if (behavior === "cancel") {
      const shutdown = new OperationShutdownError("upload");
      for (const pending of this.pending.splice(0)) {
        pending.reject(shutdown);
      }
      for (const scope of this.activeScopes) {
        scope.abortForShutdown("upload");
      }
    }
    this.closePromise = raceWithContext(this.waitForIdle(), closeScope.context)
      .catch((error: unknown) => {
        this.closeBehavior = "cancel";
        const shutdown = new OperationShutdownError("upload");
        for (const pending of this.pending.splice(0)) {
          pending.reject(shutdown);
        }
        for (const scope of this.activeScopes) {
          scope.abortForShutdown("upload");
        }
        throw error;
      })
      .finally(() => {
        closeScope.cleanup();
      });
    return this.closePromise;
  }

  status(): WorkQueueStatus {
    return Object.freeze({
      accepting: this.accepting,
      active: this.active,
      queued: this.pending.length,
      retainedBytes: this.retainedBytes,
    });
  }

  private startUnderlying(
    uploader: SlackUploader,
    image: BytesImage,
    scope: OperationScope,
    resolve: (
      value:
        | Awaited<ReturnType<SlackUploader["upload"]>>
        | PromiseLike<Awaited<ReturnType<SlackUploader["upload"]>>>,
    ) => void,
    reject: (reason?: unknown) => void,
  ): void {
    const underlying = Promise.resolve().then(() => uploader.upload(image, scope.context));
    void underlying.then(
      (value) => {
        resolve(value);
        this.finishUnderlying(scope, image.data.byteLength);
        return undefined;
      },
      (error: unknown) => {
        reject(error);
        this.finishUnderlying(scope, image.data.byteLength);
        return undefined;
      },
    );
  }

  private finishUnderlying(scope: OperationScope, byteLength: number): void {
    scope.cleanup();
    this.activeScopes.delete(scope);
    this.active -= 1;
    this.retainedBytes -= byteLength;
    const next = this.pending.shift();
    if (next !== undefined && this.closeBehavior !== "cancel") {
      this.active += 1;
      next.start();
    } else if (next !== undefined) {
      next.reject(new OperationShutdownError("upload"));
    }
    if (this.active === 0 && this.pending.length === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.active === 0 && this.pending.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }
}

export class ScheduledSlackUploader implements SlackUploader {
  private readonly scheduler: UploadScheduler;
  private readonly uploader: SlackUploader;

  constructor(scheduler: UploadScheduler, uploader: SlackUploader) {
    this.scheduler = scheduler;
    this.uploader = uploader;
  }

  upload(image: BytesImage, operation: OperationContext): ReturnType<SlackUploader["upload"]> {
    return this.scheduler.schedule(this.uploader, image, operation);
  }
}

function queueError(): SlackUploadError {
  return new SlackUploadError("Slack upload queue is full", {
    stage: SlackUploadStage.Admission,
    code: "upload_queue_full",
    retryable: true,
  });
}

function requireSignal(operation: OperationContext): AbortSignal {
  if (operation.signal === undefined) {
    throw new OperationShutdownError("upload");
  }
  return operation.signal;
}

function validatePositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

function validateNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`);
  }
}
