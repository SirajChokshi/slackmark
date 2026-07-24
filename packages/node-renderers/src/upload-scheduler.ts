import {
  OperationShutdownError,
  type BytesImage,
  type OperationControl,
  type SlackUploader,
} from "slackmark";
import { SlackUploadError, SlackUploadStage } from "slackmark/slack";

import { OperationScope, operationReason } from "./operation-control.js";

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
  private closePromise: Promise<void> | undefined;
  private closed: boolean;

  constructor(options: UploadSchedulerOptions) {
    this.concurrency = options.concurrency;
    this.maxQueueSize = options.maxQueueSize;
    this.pending = [];
    this.activeScopes = new Set();
    this.idleResolvers = [];
    this.active = 0;
    this.closePromise = undefined;
    this.closed = false;
    validatePositiveInteger(this.concurrency, "uploadConcurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxPendingUploads");
  }

  schedule(
    uploader: SlackUploader,
    image: BytesImage,
    control: OperationControl,
  ): ReturnType<SlackUploader["upload"]> {
    if (this.closed) {
      return Promise.reject(new OperationShutdownError("upload_admission"));
    }
    if (this.active >= this.concurrency && this.pending.length >= this.maxQueueSize) {
      return Promise.reject(queueError());
    }
    return new Promise((resolve, reject) => {
      let pending: PendingUpload;
      const scope = new OperationScope(control, "upload");
      const abort = (): void => {
        const index = this.pending.indexOf(pending);
        if (index >= 0) {
          this.pending.splice(index, 1);
          scope.cleanup();
          reject(operationReason(requireSignal(scope.control)));
        }
      };
      pending = {
        start: (): void => {
          scope.control.signal?.removeEventListener("abort", abort);
          this.activeScopes.add(scope);
          void scope
            .race(uploader.upload(image, scope.control))
            .then(resolve, reject)
            .finally(() => {
              scope.cleanup();
              this.activeScopes.delete(scope);
              this.active -= 1;
              this.startNext();
              this.resolveIdle();
            });
        },
        reject: (error: unknown): void => {
          scope.control.signal?.removeEventListener("abort", abort);
          scope.cleanup();
          reject(error);
        },
      };
      if (scope.control.signal?.aborted === true) {
        pending.reject(operationReason(requireSignal(scope.control)));
        return;
      }
      if (this.active < this.concurrency) {
        this.active += 1;
        pending.start();
        return;
      }
      scope.control.signal?.addEventListener("abort", abort, { once: true });
      this.pending.push(pending);
    });
  }

  close(control: OperationControl): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    this.closed = true;
    const shutdownError = new OperationShutdownError("upload");
    for (const pending of this.pending.splice(0)) {
      pending.reject(shutdownError);
    }
    for (const scope of this.activeScopes) {
      scope.abortForShutdown("upload");
    }
    const closeScope = new OperationScope(control, "upload_close");
    this.closePromise = closeScope.race(this.waitForIdle()).finally(() => {
      closeScope.cleanup();
    });
    return this.closePromise;
  }

  private startNext(): void {
    if (this.closed) {
      return;
    }
    const next = this.pending.shift();
    if (next !== undefined) {
      this.active += 1;
      next.start();
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.active === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private resolveIdle(): void {
    if (this.active !== 0) {
      return;
    }
    for (const resolve of this.idleResolvers.splice(0)) {
      resolve();
    }
  }
}

export class ScheduledSlackUploader implements SlackUploader {
  private readonly scheduler: UploadScheduler;
  private readonly uploader: SlackUploader;

  constructor(scheduler: UploadScheduler, uploader: SlackUploader) {
    this.scheduler = scheduler;
    this.uploader = uploader;
  }

  upload(image: BytesImage, control: OperationControl): ReturnType<SlackUploader["upload"]> {
    return this.scheduler.schedule(this.uploader, image, control);
  }
}

function queueError(): SlackUploadError {
  return new SlackUploadError("Slack upload queue is full", {
    stage: SlackUploadStage.GetUploadUrl,
    code: "upload_queue_full",
    retryable: true,
  });
}

function requireSignal(control: OperationControl): AbortSignal {
  if (control.signal === undefined) {
    throw new Error("Operation scope must provide a signal");
  }
  return control.signal;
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
