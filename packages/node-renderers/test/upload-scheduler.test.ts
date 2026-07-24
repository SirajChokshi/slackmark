import { describe, expect, it } from "vitest";

import type { BytesImage, OperationControl, SlackUploader } from "slackmark";

import { UploadScheduler } from "../src/upload-scheduler.js";

const CONTROL: OperationControl = { signal: undefined, deadlineMs: undefined };

describe("UploadScheduler", () => {
  it("bounds active and pending uploads and aborts queued work", async () => {
    const uploader = new BlockingUploader();
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const queuedController = new AbortController();

    const first = scheduler.schedule(uploader, image("first.png"), CONTROL);
    await uploader.started;
    const queued = scheduler.schedule(uploader, image("queued.png"), {
      signal: queuedController.signal,
      deadlineMs: undefined,
    });
    await expect(
      scheduler.schedule(uploader, image("overflow.png"), CONTROL),
    ).rejects.toMatchObject({
      code: "upload_queue_full",
      retryable: true,
    });

    queuedController.abort();
    await expect(queued).rejects.toMatchObject({ code: "operation_aborted" });
    uploader.release();
    await expect(first).resolves.toMatchObject({ fileId: "F1" });
    expect(uploader.calls).toBe(1);
    await scheduler.close(CONTROL);
  });

  it("releases an active slot when a custom uploader ignores cancellation", async () => {
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const controller = new AbortController();
    const hung = scheduler.schedule(new NeverUploader(), image("hung.png"), {
      signal: controller.signal,
      deadlineMs: undefined,
    });
    controller.abort();

    await expect(hung).rejects.toMatchObject({ code: "operation_aborted" });
    await expect(
      scheduler.schedule(new ImmediateUploader(), image("next.png"), CONTROL),
    ).resolves.toMatchObject({ fileId: "F_NEXT" });
    await scheduler.close(CONTROL);
  });

  it("rejects active, queued, and future uploads with typed shutdown", async () => {
    const uploader = new BlockingUploader();
    const scheduler = new UploadScheduler({ concurrency: 1, maxQueueSize: 1 });
    const active = scheduler.schedule(uploader, image("active.png"), CONTROL);
    await uploader.started;
    const queued = scheduler.schedule(uploader, image("queued.png"), CONTROL);
    const close = scheduler.close(CONTROL);

    await expect(active).rejects.toMatchObject({ code: "operation_shutdown" });
    await expect(queued).rejects.toMatchObject({ code: "operation_shutdown" });
    await expect(close).resolves.toBeUndefined();
    await expect(
      scheduler.schedule(new ImmediateUploader(), image("late.png"), CONTROL),
    ).rejects.toMatchObject({ code: "operation_shutdown" });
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
    _control: OperationControl,
  ): Promise<{ readonly fileId: string }> {
    this.calls += 1;
    this.signalStarted();
    await this.releasePromise;
    return { fileId: "F1" };
  }

  release(): void {
    this.signalReleased();
  }
}

class NeverUploader implements SlackUploader {
  upload(_image: BytesImage, _control: OperationControl): Promise<{ readonly fileId: string }> {
    return new Promise<{ readonly fileId: string }>(() => {});
  }
}

class ImmediateUploader implements SlackUploader {
  upload(_image: BytesImage, _control: OperationControl): Promise<{ readonly fileId: string }> {
    return Promise.resolve({ fileId: "F_NEXT" });
  }
}

function image(filename: string): BytesImage {
  return {
    kind: "bytes",
    data: new Uint8Array([137, 80, 78, 71]),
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
