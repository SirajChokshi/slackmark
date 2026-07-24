import type { BytesImage, OperationContext, SlackUploader } from "slackmark";
import { SlackUploadError, SlackUploadStage } from "slackmark/slack";

export interface UploadSchedulerOptions {
  readonly concurrency: number;
  readonly maxQueueSize: number;
}

interface PendingUpload {
  start(): void;
  reject(error: SlackUploadError): void;
}

export class UploadScheduler {
  private readonly concurrency: number;
  private readonly maxQueueSize: number;
  private readonly pending: PendingUpload[];
  private active: number;

  constructor(options: UploadSchedulerOptions) {
    this.concurrency = options.concurrency;
    this.maxQueueSize = options.maxQueueSize;
    this.pending = [];
    this.active = 0;
    validatePositiveInteger(this.concurrency, "uploadConcurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxPendingUploads");
  }

  schedule(
    uploader: SlackUploader,
    image: BytesImage,
    context: OperationContext,
  ): ReturnType<SlackUploader["upload"]> {
    if (this.active >= this.concurrency && this.pending.length >= this.maxQueueSize) {
      return Promise.reject(queueError());
    }
    return new Promise((resolve, reject) => {
      let pending: PendingUpload;
      const abort = (): void => {
        const index = this.pending.indexOf(pending);
        if (index >= 0) {
          this.pending.splice(index, 1);
          reject(abortedError());
        }
      };
      pending = {
        start: (): void => {
          context.signal?.removeEventListener("abort", abort);
          void raceUpload(uploader.upload(image, context), context)
            .then(resolve, reject)
            .finally(() => {
              this.active -= 1;
              this.startNext();
            });
        },
        reject: (error: SlackUploadError): void => {
          context.signal?.removeEventListener("abort", abort);
          reject(error);
        },
      };
      if (context.signal?.aborted === true) {
        pending.reject(abortedError());
        return;
      }
      if (this.active < this.concurrency) {
        this.active += 1;
        pending.start();
        return;
      }
      context.signal?.addEventListener("abort", abort, { once: true });
      this.pending.push(pending);
    });
  }

  private startNext(): void {
    const next = this.pending.shift();
    if (next !== undefined) {
      this.active += 1;
      next.start();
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

  upload(image: BytesImage, context: OperationContext = {}): ReturnType<SlackUploader["upload"]> {
    return this.scheduler.schedule(this.uploader, image, context);
  }
}

function queueError(): SlackUploadError {
  return new SlackUploadError("Slack upload queue is full", {
    stage: SlackUploadStage.GetUploadUrl,
    code: "upload_queue_full",
    retryable: true,
  });
}

function abortedError(): SlackUploadError {
  return new SlackUploadError("Slack upload was aborted", {
    stage: SlackUploadStage.GetUploadUrl,
    code: "aborted",
    retryable: true,
  });
}

function raceUpload<T>(promise: Promise<T>, context: OperationContext): Promise<T> {
  const signal = context.signal;
  if (signal === undefined) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(abortedError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      signal.removeEventListener("abort", onAbort);
      reject(abortedError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    void promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
        return undefined;
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
        return undefined;
      },
    );
  });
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
