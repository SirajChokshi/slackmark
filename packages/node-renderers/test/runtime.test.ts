import type { BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";
import { describe, expect, it } from "vitest";

import { NodeRenderErrorCode } from "../src/errors.js";
import {
  PuppeteerRenderRuntime,
  type BrowserHandle,
  type BrowserLauncher,
  type PuppeteerOperationContext,
} from "../src/puppeteer-render-runtime.js";

describe("PuppeteerRenderRuntime", () => {
  it("bounds pending work and includes queue wait in the timeout", async () => {
    const launcher = new SlowFailingLauncher(50);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
      perRenderTimeoutMs: 10,
    });

    const first = runtime.run(async () => "first");
    const second = runtime.run(async () => "second");
    await expect(runtime.run(async () => "third")).rejects.toMatchObject({
      code: NodeRenderErrorCode.QueueFull,
    });
    await Promise.all([
      expect(first).rejects.toMatchObject({ code: NodeRenderErrorCode.Timeout }),
      expect(second).rejects.toMatchObject({ code: NodeRenderErrorCode.Timeout }),
    ]);
    await wait(15);
    expect(launcher.calls).toBe(1);

    await wait(60);
    expect(launcher.calls).toBe(1);
    await runtime.close();
  });

  it("sanitizes browser-launch failures", async () => {
    const launchCause = new Error("spawn ENOENT");
    const runtime = new PuppeteerRenderRuntime({
      launcher: new RejectingLauncher(launchCause),
    });

    const error = await captureError(runtime.run(async () => "unused"));

    expect(error).toMatchObject({
      code: NodeRenderErrorCode.BrowserFailed,
      message: "Chromium launch failed",
      cause: launchCause,
    });
    await runtime.close();
  });

  it("normalizes browser close failures and preserves their cause", async () => {
    const closeCause = new Error("close transport failed");
    const runtime = new PuppeteerRenderRuntime({
      launcher: new StaticBrowserLauncher(new CloseFailingBrowser(closeCause)),
    });

    await expect(runtime.run(async () => "unused")).rejects.toMatchObject({
      code: NodeRenderErrorCode.RenderFailed,
    });
    const firstClose = runtime.close();
    expect(runtime.close()).toBe(firstClose);
    const error = await captureError(firstClose);

    expect(error).toMatchObject({
      code: NodeRenderErrorCode.CloseFailed,
      message: "Chromium close failed",
      stage: "browser_close",
      retryable: true,
      cause: closeCause,
    });
  });

  it("rejects queued jobs and future admission when closing", async () => {
    const launcher = new SlowFailingLauncher(30);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
      perRenderTimeoutMs: 10,
    });

    const active = runtime.run(async () => "active");
    const queued = runtime.run(async () => "queued");
    const close = runtime.close();

    await expect(queued).rejects.toMatchObject({ code: NodeRenderErrorCode.Closed });
    await expect(runtime.run(async () => "late")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
    });
    await expect(active).rejects.toMatchObject({ code: NodeRenderErrorCode.Timeout });
    await wait(40);
    await close;
  });

  it("validates queue configuration", () => {
    expect(
      () =>
        new PuppeteerRenderRuntime({
          launcher: new RejectingLauncher(),
          concurrency: 0,
        }),
    ).toThrow("concurrency must be a positive integer");
    expect(
      () =>
        new PuppeteerRenderRuntime({
          launcher: new RejectingLauncher(),
          maxQueueSize: -1,
        }),
    ).toThrow("maxQueueSize must be a non-negative integer");
  });

  it("releases a slot when a custom launcher never settles", async () => {
    const runtime = new PuppeteerRenderRuntime({
      launcher: new NeverLauncher(),
      launchTimeoutMs: 5,
      perRenderTimeoutMs: 20,
      cleanupTimeoutMs: 5,
    });

    await expect(runtime.run(async () => "unreachable")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Timeout,
      retryable: true,
    });
    await expect(settlesWithin(runtime.close(), 100)).resolves.toBeUndefined();
  });

  it("forces browser cleanup when close never settles", async () => {
    const browser = new NeverClosingBrowser();
    const runtime = new PuppeteerRenderRuntime({
      launcher: new StaticBrowserLauncher(browser),
      cleanupTimeoutMs: 5,
    });
    await expect(runtime.run(async () => "unused")).rejects.toMatchObject({
      code: NodeRenderErrorCode.RenderFailed,
    });

    await expect(settlesWithin(runtime.close(), 100)).rejects.toMatchObject({
      code: NodeRenderErrorCode.CleanupFailed,
      stage: "context_cleanup",
    });
    expect(browser.forceCloseCalls).toBe(1);
  });

  it("keeps a shared launch alive when one waiting job aborts", async () => {
    const browser = new ContextFailingBrowser();
    const launcher = new DelayedBrowserLauncher(browser, 25);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 2,
      perRenderTimeoutMs: 1_000,
    });
    const controller = new AbortController();

    const first = runtime.run(async () => "first", { signal: controller.signal });
    const second = runtime.run(async () => "second");
    controller.abort();

    await expect(first).rejects.toMatchObject({ code: NodeRenderErrorCode.Aborted });
    await expect(second).rejects.toMatchObject({ code: NodeRenderErrorCode.RenderFailed });
    expect(launcher.calls).toBe(1);
    expect(browser.forceCloseCalls).toBe(0);
    await runtime.close();
  });
});

class RejectingLauncher implements BrowserLauncher {
  readonly error: Error;

  constructor(error = new Error("launch failed")) {
    this.error = error;
  }

  launch(_options: LaunchOptions, _operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    return Promise.reject(this.error);
  }
}

class SlowFailingLauncher implements BrowserLauncher {
  readonly delayMs: number;
  calls: number;

  constructor(delayMs: number) {
    this.delayMs = delayMs;
    this.calls = 0;
  }

  launch(_options: LaunchOptions, _operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    this.calls += 1;
    return new Promise<BrowserHandle>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error("late launch failure"));
      }, this.delayMs);
    });
  }
}

class NeverLauncher implements BrowserLauncher {
  launch(_options: LaunchOptions, _operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    return new Promise<BrowserHandle>(() => {});
  }
}

class DelayedBrowserLauncher implements BrowserLauncher {
  readonly browser: BrowserHandle;
  readonly delayMs: number;
  calls: number;

  constructor(browser: BrowserHandle, delayMs: number) {
    this.browser = browser;
    this.delayMs = delayMs;
    this.calls = 0;
  }

  launch(_options: LaunchOptions, _operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    this.calls += 1;
    return new Promise<BrowserHandle>((resolve) => {
      setTimeout(() => {
        resolve(this.browser);
      }, this.delayMs);
    });
  }
}

class StaticBrowserLauncher implements BrowserLauncher {
  readonly browser: BrowserHandle;

  constructor(browser: BrowserHandle) {
    this.browser = browser;
  }

  launch(_options: LaunchOptions, _operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    return Promise.resolve(this.browser);
  }
}

class CloseFailingBrowser implements BrowserHandle {
  readonly connected: boolean;
  private readonly closeError: Error;

  constructor(closeError: Error) {
    this.connected = true;
    this.closeError = closeError;
  }

  createBrowserContext(_options?: BrowserContextOptions): Promise<BrowserContext> {
    return Promise.reject(new Error("context creation failed"));
  }

  close(): Promise<void> {
    return Promise.reject(this.closeError);
  }

  forceClose(): Promise<void> {
    return Promise.resolve();
  }

  on(_event: "disconnected", _handler: () => void): void {}
}

class NeverClosingBrowser implements BrowserHandle {
  readonly connected: boolean;
  forceCloseCalls: number;

  constructor() {
    this.connected = true;
    this.forceCloseCalls = 0;
  }

  createBrowserContext(_options?: BrowserContextOptions): Promise<BrowserContext> {
    return Promise.reject(new Error("context creation failed"));
  }

  close(): Promise<void> {
    return new Promise<void>(() => {});
  }

  forceClose(): Promise<void> {
    this.forceCloseCalls += 1;
    return Promise.resolve();
  }

  on(_event: "disconnected", _handler: () => void): void {}
}

class ContextFailingBrowser implements BrowserHandle {
  readonly connected: boolean;
  forceCloseCalls: number;

  constructor() {
    this.connected = true;
    this.forceCloseCalls = 0;
  }

  createBrowserContext(_options?: BrowserContextOptions): Promise<BrowserContext> {
    return Promise.reject(new Error("context unavailable"));
  }

  close(): Promise<void> {
    return Promise.resolve();
  }

  forceClose(): Promise<void> {
    this.forceCloseCalls += 1;
    return Promise.resolve();
  }

  on(_event: "disconnected", _handler: () => void): void {}
}

function wait(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}

function settlesWithin<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error("Promise did not settle"));
      }, timeoutMs);
    }),
  ]);
}
