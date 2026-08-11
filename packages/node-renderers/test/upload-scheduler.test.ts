import { describe, expect, it } from "vitest";

import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
} from "slackmark";

import { createOperationScope } from "../src/operation-control.js";
import { UploadScheduler } from "../src/upload-scheduler.js";

const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

describe("UploadScheduler", () => {
  it("rejects queue bounds as RangeError, not ConfigurationError", () => {
    expect(() => new UploadScheduler({ concurrency: 0, maxQueueSize: 1 })).toThrow(
      expect.objectContaining({
        name: "RangeError",
        message: "upload.concurrency must be a positive integer",
      }),
    );
    expect(() => new UploadScheduler({ concurrency: 1, maxQueueSize: -1 })).toThrow(
      expect.objectContaining({
        name: "RangeError",
        message: "upload.maxQueueSize must be a non-negative integer",
      }),
    );
  });

  it("bounds active and pending uploads and aborts queued work", async () => {
    const uploader = new BlockingUploader();
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const queuedController = new AbortController();

    const first = scheduler.schedule(uploader, image("first.png"), CONTEXT);
    await uploader.started;
    const queued = scheduler.schedule(uploader, image("queued.png"), {
      signal: queuedController.signal,
      deadlineMs: undefined,
    });
    await expect(
      scheduler.schedule(uploader, image("overflow.png"), CONTEXT),
    ).rejects.toMatchObject({ code: "upload_queue_full" });

    queuedController.abort();
    await expect(queued).rejects.toMatchObject({ code: "operation_aborted" });
    uploader.release();
    await expect(first).resolves.toMatchObject({ fileId: "FUPLOAD1" });
    expect(uploader.calls).toBe(1);
  });

  it("retains active slots and image bytes until the underlying uploader settles", async () => {
    const uploader = new BlockingUploader();
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const controller = new AbortController();
    const active = scheduler.schedule(uploader, image("active.png"), {
      signal: controller.signal,
      deadlineMs: undefined,
    });
    await uploader.started;
    const nextUploader = new ImmediateUploader();
    const next = scheduler.schedule(nextUploader, image("next.png"), CONTEXT);

    controller.abort();
    expect(scheduler.status()).toMatchObject({
      active: 1,
      queued: 1,
      retainedBytes: 16,
    });
    expect(nextUploader.calls).toBe(0);

    uploader.release();
    await expect(active).resolves.toMatchObject({ fileId: "FUPLOAD1" });
    await expect(next).resolves.toMatchObject({ fileId: "FNEXT123" });
    expect(scheduler.status()).toMatchObject({
      active: 0,
      queued: 0,
      retainedBytes: 0,
    });
  });

  it("releases a slot through the same path for synchronous throws", async () => {
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });

    await expect(
      scheduler.schedule(new ThrowingUploader(), image("throw.png"), CONTEXT),
    ).rejects.toThrow("sync throw");
    await waitUntil(() => scheduler.status().active === 0);
    await expect(
      scheduler.schedule(new ImmediateUploader(), image("next.png"), CONTEXT),
    ).resolves.toMatchObject({ fileId: "FNEXT123" });
  });

  it("drains queued work or cancels cooperatively during close", async () => {
    const drainingUploader = new BlockingUploader();
    const draining = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const active = draining.schedule(drainingUploader, image("active.png"), CONTEXT);
    await drainingUploader.started;
    const queued = draining.schedule(new ImmediateUploader(), image("queued.png"), CONTEXT);
    const drainClose = draining.close(CONTEXT, "drain");
    expect(draining.status().accepting).toBe(false);
    drainingUploader.release();
    await expect(active).resolves.toBeDefined();
    await expect(queued).resolves.toBeDefined();
    await expect(drainClose).resolves.toBeUndefined();

    const cancelUploader = new BlockingUploader();
    const cancelling = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const cancelled = cancelling.schedule(cancelUploader, image("cancel.png"), CONTEXT);
    await cancelUploader.started;
    const scope = createOperationScope({ timeoutMs: 10 }, "close");
    const cancelClose = cancelling.close(scope.context, "cancel");
    await expect(cancelClose).rejects.toMatchObject({
      code: "operation_deadline_exceeded",
    });
    expect(cancelling.status().active).toBe(1);
    cancelUploader.release();
    await expect(cancelled).resolves.toMatchObject({ fileId: "FUPLOAD1" });
    await waitUntil(() => cancelling.status().active === 0);
    scope.cleanup();
  });
});

class BlockingUploader implements SlackUploader {
  readonly started: Promise<void>;
  calls: number;
  private readonly releasePromise: Promise<void>;
  private readonly signalStarted: () => void;
  private readonly signalReleased: () => void;

  constructor() {
    const started = deferred();
    const released = deferred();
    this.started = started.promise;
    this.calls = 0;
    this.releasePromise = released.promise;
    this.signalStarted = started.resolve;
    this.signalReleased = released.resolve;
  }

  async upload(
    _image: BytesImage,
    _operation: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.calls += 1;
    this.signalStarted();
    await this.releasePromise;
    return { fileId: "FUPLOAD1", receipt: receipt("FUPLOAD1") };
  }

  release(): void {
    this.signalReleased();
  }
}

class ImmediateUploader implements SlackUploader {
  calls: number;

  constructor() {
    this.calls = 0;
  }

  upload(
    _image: BytesImage,
    _operation: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.calls += 1;
    return Promise.resolve({
      fileId: "FNEXT123",
      receipt: receipt("FNEXT123"),
    });
  }
}

class ThrowingUploader implements SlackUploader {
  upload(
    _image: BytesImage,
    _operation: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    throw new Error("sync throw");
  }
}

function receipt(fileId: string): UploadReceipt {
  return {
    kind: "upload",
    provider: "test",
    phase: UploadPhase.Completed,
    fileId,
    shared: false,
    processing: UploadProcessing.NotRequested,
    retrySafety: RetrySafety.Never,
  };
}

function image(filename: string): BytesImage {
  return {
    kind: "bytes",
    data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    mimeType: "image/png",
    filename,
  };
}

function deferred(): {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
} {
  let resolvePromise: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return {
    promise,
    resolve: (): void => {
      resolvePromise?.();
    },
  };
}

async function waitUntil(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (condition()) {
      return;
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 5);
    });
  }
  throw new Error("Condition did not become true");
}
