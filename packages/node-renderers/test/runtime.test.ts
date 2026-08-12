import type { BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";
import { describe, expect, it, vi } from "vitest";

import { OperationShutdownError, type OperationContext } from "slackmark";

import { NodeRenderErrorCode } from "../src/errors.js";
import {
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
  type BrowserHandle,
  type BrowserLauncher,
} from "../src/puppeteer-render-runtime.js";

const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

describe("PuppeteerRenderRuntime", () => {
  it("bounds pending work and includes queue wait in the absolute deadline", async () => {
    const launcher = new SlowFailingLauncher(50);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
    });
    const control = deadlineControl(10);

    const first = runtime.run(async () => "first", control);
    const second = runtime.run(async () => "second", control);
    await expect(runtime.run(async () => "third", CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.QueueFull,
    });
    await Promise.all([
      expect(first).rejects.toMatchObject({ code: "operation_deadline_exceeded" }),
      expect(second).rejects.toMatchObject({ code: "operation_deadline_exceeded" }),
    ]);
    expect(launcher.calls).toBe(1);
    await runtime.close(CONTEXT);
  });

  it("sanitizes browser-launch failures", async () => {
    const launchCause = new Error("spawn ENOENT");
    const runtime = new PuppeteerRenderRuntime({
      launcher: new RejectingLauncher(launchCause),
    });

    const error = await captureError(runtime.run(async () => "unused", CONTEXT));

    expect(error).toMatchObject({
      code: NodeRenderErrorCode.BrowserFailed,
      message: "Chromium launch failed",
      cause: launchCause,
    });
    await runtime.close(CONTEXT);
  });

  it("classifies browser disconnects as retryable lifecycle failures", async () => {
    const runtime = new PuppeteerRenderRuntime({
      launcher: new StaticBrowserLauncher(
        new ContextFailingBrowser(new Error("Target closed: disconnected")),
      ),
    });

    await expect(runtime.run(async () => "unused", CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.BrowserDisconnected,
      stage: "browser",
      retryable: true,
    });
    await runtime.close(CONTEXT);
  });

  it("normalizes browser close failures and preserves their cause", async () => {
    const closeCause = new Error("close transport failed");
    const runtime = new PuppeteerRenderRuntime({
      launcher: new StaticBrowserLauncher(new CloseFailingBrowser(closeCause)),
    });

    await expect(runtime.run(async () => "unused", CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.ContextFailed,
      stage: "context_create",
    });
    const firstClose = runtime.close(CONTEXT);
    expect(runtime.close(CONTEXT)).toBe(firstClose);
    const error = await captureError(firstClose);

    expect(error).toMatchObject({
      code: NodeRenderErrorCode.CloseFailed,
      stage: "browser_close",
      retryable: true,
    });
  });

  it("rejects queued, active, and future work with typed shutdown", async () => {
    const launcher = new SlowFailingLauncher(30);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
    });

    const active = runtime.run(async () => "active", CONTEXT);
    const queued = runtime.run(async () => "queued", CONTEXT);
    const close = runtime.close(CONTEXT);

    await expect(queued).rejects.toMatchObject({ code: "operation_shutdown" });
    await expect(active).rejects.toMatchObject({ code: "operation_shutdown" });
    await expect(runtime.run(async () => "late", CONTEXT)).rejects.toMatchObject({
      code: "operation_shutdown",
    });
    await expect(close).resolves.toBeUndefined();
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
    ).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        message: "maxQueueSize must be a non-negative integer",
      }),
    );
    expect(
      () =>
        new PuppeteerRenderRuntime({
          launcher: new RejectingLauncher(),
          unknown: true,
        } as never),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(() => new PuppeteerRenderRuntime(new Date() as never)).toThrow(
      expect.objectContaining({ name: "ConfigurationError" }),
    );
    expect(
      () =>
        new PuppeteerRenderRuntime({
          launcher: {} as never,
        }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(
      () =>
        new PuppeteerRenderRuntime({
          launcher: new RejectingLauncher(),
          launchOptions: new Date() as never,
        }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
  });

  it("times out close while a custom launcher never settles", async () => {
    const runtime = new PuppeteerRenderRuntime({
      launcher: new NeverLauncher(),
    });

    await expect(runtime.run(async () => "unreachable", deadlineControl(5))).rejects.toMatchObject({
      code: "operation_deadline_exceeded",
    });
    expect(runtime.status().active).toBe(1);
    await expect(runtime.close(deadlineControl(20), "cancel")).rejects.toMatchObject({
      code: "operation_deadline_exceeded",
    });
    expect(runtime.status().active).toBe(1);
  });

  it("retains raw launch settlement, avoids replacement, and retries after late failure", async () => {
    const launcher = new ControlledLauncher();
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 2,
    });
    const first = runtime.run(async () => "first", deadlineControl(5));
    const second = runtime.run(async () => "second", deadlineControl(100));
    await expect(first).rejects.toMatchObject({
      code: "operation_deadline_exceeded",
    });
    expect(launcher.calls).toBe(1);
    expect(runtime.status().active).toBe(2);

    launcher.reject(new Error("late launch failure"));
    await expect(second).rejects.toMatchObject({
      code: NodeRenderErrorCode.BrowserFailed,
    });
    await waitUntil(() => runtime.status().active === 0);

    const third = runtime.run(async () => "third", CONTEXT);
    await Promise.resolve();
    expect(launcher.calls).toBe(2);
    launcher.reject(new Error("second launch failure"));
    await expect(third).rejects.toMatchObject({
      code: NodeRenderErrorCode.BrowserFailed,
    });
    await runtime.close(CONTEXT);
  });

  it("force-closes late launch success exactly once after close abandonment", async () => {
    const launcher = new ControlledLauncher();
    const runtime = new PuppeteerRenderRuntime({ launcher });
    const active = runtime.run(async () => "never", CONTEXT);
    const activeError = captureError(active);
    await expect(runtime.close(deadlineControl(20), "cancel")).rejects.toMatchObject({
      code: "operation_deadline_exceeded",
    });

    const browser = new ContextFailingBrowser();
    launcher.resolve(browser);
    expect(await activeError).toMatchObject({ code: "operation_shutdown" });
    await waitUntil(() => runtime.status().active === 0);
    expect(browser.forceCloseCalls).toBe(1);
    expect(launcher.calls).toBe(1);
  });

  it("surfaces force-close cleanup failures", async () => {
    const browser = new ForceFailingBrowser();
    const runtime = new PuppeteerRenderRuntime({
      launcher: new StaticBrowserLauncher(browser),
    });
    await expect(runtime.run(async () => "unused", CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.ContextFailed,
    });

    await expect(runtime.close(CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.CleanupFailed,
      stage: "browser_cleanup",
    });
    expect(browser.forceCloseCalls).toBe(1);
  });

  it("resolves when graceful close lands while forced teardown is still running", async () => {
    vi.useFakeTimers();
    try {
      const browser = new ControlledCloseBrowser();
      const runtime = new PuppeteerRenderRuntime({
        launcher: new StaticBrowserLauncher(browser),
      });
      await expect(runtime.run(async () => "unused", CONTEXT)).rejects.toMatchObject({
        code: NodeRenderErrorCode.ContextFailed,
      });

      const closing = runtime.close(CONTEXT);
      const closed = captureSettled(closing);
      await vi.advanceTimersByTimeAsync(2_500);
      expect(browser.forceCloseCalls).toBe(1);

      browser.finishClose();
      browser.finishForceClose();
      await vi.advanceTimersByTimeAsync(0);

      await expect(closing).resolves.toBeUndefined();
      expect(await closed).toBe("resolved");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a shared launch alive when one waiting job aborts", async () => {
    const browser = new ContextFailingBrowser();
    const launcher = new DelayedBrowserLauncher(browser, 25);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 2,
    });
    const controller = new AbortController();

    const first = runtime.run(async () => "first", {
      signal: controller.signal,
      deadlineMs: undefined,
    });
    const second = runtime.run(async () => "second", CONTEXT);
    controller.abort();

    await expect(first).rejects.toMatchObject({ code: "operation_aborted" });
    await expect(second).rejects.toMatchObject({ code: NodeRenderErrorCode.ContextFailed });
    expect(launcher.calls).toBe(1);
    expect(browser.forceCloseCalls).toBe(0);
    await runtime.close(CONTEXT);
  });
});

describe("PuppeteerBrowserLauncher", () => {
  it("kills a browser that finishes launching after the launch was abandoned", async () => {
    const browser = new ContextFailingBrowser();
    const launch = new ManualPuppeteerLaunch(browser);
    const launcher = new PuppeteerBrowserLauncher((options) => launch.start(options));
    const controller = new AbortController();
    const shutdown = new OperationShutdownError("browser_launch");

    const launching = launcher.launch({}, { signal: controller.signal, deadlineMs: undefined });
    // Synchronise on the launch actually being in flight rather than on elapsed time.
    await launch.started;
    controller.abort(shutdown);
    await settleMicrotasks();
    expect(browser.forceCloseCalls).toBe(0);

    // Chromium finishes coming up only now, long after everyone gave up on it.
    launch.finish();
    await expect(launching).rejects.toBe(shutdown);
    expect(browser.forceCloseCalls).toBe(1);
    expect(launch.calls).toBe(1);
  });

  it("hands the browser over untouched when the launch wins the race", async () => {
    const browser = new ContextFailingBrowser();
    const launch = new ManualPuppeteerLaunch(browser);
    const launcher = new PuppeteerBrowserLauncher((options) => launch.start(options));

    const launching = launcher.launch({}, CONTEXT);
    await launch.started;
    launch.finish();

    await expect(launching).resolves.toBe(browser);
    expect(browser.forceCloseCalls).toBe(0);
  });
});

describe("cold-start shutdown", () => {
  it("does not finish a cancel close while an abandoned cold start is still coming up", async () => {
    const browser = new ContextFailingBrowser();
    const launch = new ManualPuppeteerLaunch(browser);
    const runtime = new PuppeteerRenderRuntime({
      launcher: new PuppeteerBrowserLauncher((options) => launch.start(options)),
    });

    const warm = runtime.warmup(CONTEXT);
    await launch.started;

    const closing = runtime.close(CONTEXT, "cancel");
    let closeSettled = false;
    void closing.then(
      () => {
        closeSettled = true;
        return undefined;
      },
      () => {
        closeSettled = true;
        return undefined;
      },
    );

    // Nothing downstream can settle while the launch promise is unresolved, so this is a
    // fact about the design rather than a timing window.
    await settleMicrotasks();
    expect(closeSettled).toBe(false);
    expect(browser.forceCloseCalls).toBe(0);

    launch.finish();
    await closing;
    expect(closeSettled).toBe(true);
    expect(browser.forceCloseCalls).toBe(1);
    await expect(warm).rejects.toMatchObject({ code: "operation_shutdown" });
  });
});

/** A launch the test starts and finishes explicitly: no timers, no elapsed-time races. */
class ManualPuppeteerLaunch {
  readonly started: Promise<void>;
  readonly browser: BrowserHandle;
  calls: number;
  private readonly markStarted: () => void;
  private settle: ((handle: BrowserHandle) => void) | undefined;

  constructor(browser: BrowserHandle) {
    let markStarted: () => void = () => {};
    this.started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    this.browser = browser;
    this.calls = 0;
    this.markStarted = markStarted;
    this.settle = undefined;
  }

  start(_options: LaunchOptions): Promise<BrowserHandle> {
    this.calls += 1;
    const pending = new Promise<BrowserHandle>((resolve) => {
      this.settle = resolve;
    });
    this.markStarted();
    return pending;
  }

  finish(): void {
    this.settle?.(this.browser);
    this.settle = undefined;
  }
}

async function settleMicrotasks(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    await Promise.resolve();
  }
}

class RejectingLauncher implements BrowserLauncher {
  readonly error: Error;

  constructor(error = new Error("launch failed")) {
    this.error = error;
  }

  launch(_options: LaunchOptions, _context: OperationContext): Promise<BrowserHandle> {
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

  launch(_options: LaunchOptions, _context: OperationContext): Promise<BrowserHandle> {
    this.calls += 1;
    return new Promise<BrowserHandle>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error("late launch failure"));
      }, this.delayMs);
    });
  }
}

class NeverLauncher implements BrowserLauncher {
  launch(_options: LaunchOptions, _context: OperationContext): Promise<BrowserHandle> {
    return new Promise<BrowserHandle>(() => {});
  }
}

class ControlledLauncher implements BrowserLauncher {
  private pending:
    | {
        readonly resolve: (browser: BrowserHandle) => void;
        readonly reject: (error: unknown) => void;
      }
    | undefined;
  calls: number;

  constructor() {
    this.pending = undefined;
    this.calls = 0;
  }

  launch(): Promise<BrowserHandle> {
    this.calls += 1;
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
    });
  }

  resolve(browser: BrowserHandle): void {
    this.pending?.resolve(browser);
    this.pending = undefined;
  }

  reject(error: unknown): void {
    this.pending?.reject(error);
    this.pending = undefined;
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

  launch(_options: LaunchOptions, _context: OperationContext): Promise<BrowserHandle> {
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

  launch(_options: LaunchOptions, _context: OperationContext): Promise<BrowserHandle> {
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

class ForceFailingBrowser implements BrowserHandle {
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
    return Promise.reject(new Error("close failed"));
  }

  forceClose(): Promise<void> {
    this.forceCloseCalls += 1;
    return Promise.reject(new Error("force close failed"));
  }

  on(_event: "disconnected", _handler: () => void): void {}
}

/** Close and forceClose both stay pending until the test releases them. */
class ControlledCloseBrowser implements BrowserHandle {
  readonly connected: boolean;
  forceCloseCalls: number;
  private releaseClose: (() => void) | undefined;
  private releaseForceClose: (() => void) | undefined;

  constructor() {
    this.connected = true;
    this.forceCloseCalls = 0;
    this.releaseClose = undefined;
    this.releaseForceClose = undefined;
  }

  createBrowserContext(_options?: BrowserContextOptions): Promise<BrowserContext> {
    return Promise.reject(new Error("context creation failed"));
  }

  close(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.releaseClose = resolve;
    });
  }

  forceClose(): Promise<void> {
    this.forceCloseCalls += 1;
    return new Promise<void>((resolve) => {
      this.releaseForceClose = resolve;
    });
  }

  finishClose(): void {
    this.releaseClose?.();
  }

  finishForceClose(): void {
    this.releaseForceClose?.();
  }

  on(_event: "disconnected", _handler: () => void): void {}
}

class ContextFailingBrowser implements BrowserHandle {
  readonly connected: boolean;
  forceCloseCalls: number;
  private readonly error: Error;

  constructor(error = new Error("context unavailable")) {
    this.connected = true;
    this.forceCloseCalls = 0;
    this.error = error;
  }

  createBrowserContext(_options?: BrowserContextOptions): Promise<BrowserContext> {
    return Promise.reject(this.error);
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

function deadlineControl(milliseconds: number): OperationContext {
  return { signal: undefined, deadlineMs: Date.now() + milliseconds };
}

function captureSettled(promise: Promise<unknown>): Promise<"resolved" | "rejected"> {
  return promise.then(
    () => "resolved" as const,
    () => "rejected" as const,
  );
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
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
