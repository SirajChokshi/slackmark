import type { Browser, BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";
import type { OperationContext } from "slackmark";

import { NodeRenderError, NodeRenderErrorCode, normalizeNodeRenderError } from "./errors.js";

const DEFAULT_CONCURRENCY = 2;
const DEFAULT_MAX_QUEUE_SIZE = 32;
const DEFAULT_LAUNCH_TIMEOUT_MS = 10_000;
const DEFAULT_RENDER_TIMEOUT_MS = 10_000;
const DEFAULT_CLEANUP_TIMEOUT_MS = 2_000;
const DENY_NETWORK_PROXY = "http://127.0.0.1:9";

export interface PuppeteerOperationContext {
  readonly signal: AbortSignal;
  readonly deadline: number;
}

export type PuppeteerRenderJob<T> = (
  context: BrowserContext,
  operation: PuppeteerOperationContext,
) => Promise<T>;

/**
 * Narrow browser process boundary returned by {@link BrowserLauncher}.
 */
export interface BrowserHandle {
  readonly connected: boolean;
  createBrowserContext(options?: BrowserContextOptions): Promise<BrowserContext>;
  close(): Promise<void>;
  forceClose(): Promise<void>;
  on(event: "disconnected", handler: () => void): void;
}

/**
 * Injectable browser-launch boundary.
 */
export interface BrowserLauncher {
  launch(options: LaunchOptions, operation: PuppeteerOperationContext): Promise<BrowserHandle>;
}

/**
 * Shared execution boundary used by byte renderers.
 */
export interface RenderRuntime {
  run<T>(job: PuppeteerRenderJob<T>, context?: OperationContext): Promise<T>;
  warmup(context?: OperationContext): Promise<void>;
  close(): Promise<void>;
}

export interface PuppeteerRenderRuntimeOptions {
  readonly launcher: BrowserLauncher;
  readonly launchOptions?: LaunchOptions | undefined;
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
  readonly launchTimeoutMs?: number | undefined;
  readonly perRenderTimeoutMs?: number | undefined;
  readonly cleanupTimeoutMs?: number | undefined;
}

interface PendingJob {
  start(): void;
  reject(error: NodeRenderError): void;
}

interface JobControl<T> {
  isTimedOut(): boolean;
  setTimeoutHandler(handler: () => void): void;
  readonly operation: PuppeteerOperationContext;
  resolve(value: T | PromiseLike<T>): void;
  reject(error: unknown): void;
  clearTimeout(): void;
}

type JobOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

/**
 * Lazy reusable Puppeteer browser with isolated contexts and a bounded FIFO queue.
 */
export class PuppeteerRenderRuntime implements RenderRuntime, AsyncDisposable {
  private readonly launcher: BrowserLauncher;
  private readonly launchOptions: LaunchOptions;
  private readonly concurrency: number;
  private readonly maxQueueSize: number;
  private readonly launchTimeoutMs: number;
  private readonly perRenderTimeoutMs: number;
  private readonly cleanupTimeoutMs: number;
  private readonly contextOptions: BrowserContextOptions;
  private readonly pendingJobs: PendingJob[];
  private readonly idleResolvers: Array<() => void>;
  private activeJobs: number;
  private browserPromise: Promise<BrowserHandle> | undefined;
  private closePromise: Promise<void> | undefined;
  private closed: boolean;

  constructor(options: PuppeteerRenderRuntimeOptions) {
    this.launcher = options.launcher;
    this.launchOptions = {
      headless: "shell",
      ...options.launchOptions,
      args: [...(options.launchOptions?.args ?? [])],
    };
    this.concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
    this.maxQueueSize = options.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE;
    this.launchTimeoutMs = options.launchTimeoutMs ?? DEFAULT_LAUNCH_TIMEOUT_MS;
    this.perRenderTimeoutMs = options.perRenderTimeoutMs ?? DEFAULT_RENDER_TIMEOUT_MS;
    this.cleanupTimeoutMs = options.cleanupTimeoutMs ?? DEFAULT_CLEANUP_TIMEOUT_MS;
    this.contextOptions = {
      proxyServer: DENY_NETWORK_PROXY,
      // Chromium bypasses loopback implicitly unless this special token removes it.
      proxyBypassList: ["<-loopback>"],
      downloadBehavior: { policy: "deny" },
    };
    this.pendingJobs = [];
    this.idleResolvers = [];
    this.activeJobs = 0;
    this.browserPromise = undefined;
    this.closePromise = undefined;
    this.closed = false;

    validatePositiveInteger(this.concurrency, "concurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxQueueSize");
    validatePositiveFinite(this.launchTimeoutMs, "launchTimeoutMs");
    validatePositiveFinite(this.perRenderTimeoutMs, "perRenderTimeoutMs");
    validatePositiveFinite(this.cleanupTimeoutMs, "cleanupTimeoutMs");
  }

  run<T>(job: PuppeteerRenderJob<T>, context: OperationContext = {}): Promise<T> {
    if (this.closed) {
      return Promise.reject(
        new NodeRenderError(NodeRenderErrorCode.Closed, "Render runtime is closed"),
      );
    }
    if (this.activeJobs >= this.concurrency && this.pendingJobs.length >= this.maxQueueSize) {
      return Promise.reject(
        new NodeRenderError(
          NodeRenderErrorCode.QueueFull,
          `Render queue is full (max ${String(this.maxQueueSize)} pending)`,
        ),
      );
    }
    if (context.signal?.aborted === true) {
      return Promise.reject(
        new NodeRenderError(NodeRenderErrorCode.Aborted, "Render operation aborted", {
          stage: "admission",
          retryable: true,
          cause: context.signal.reason,
        }),
      );
    }

    return new Promise<T>((resolve, reject) => {
      let pending: PendingJob;
      let timeoutHandler: (() => void) | undefined;
      let timedOut = false;
      let settled = false;
      const controller = new AbortController();
      const deadline = Math.min(
        Date.now() + this.perRenderTimeoutMs,
        context.deadline ?? Number.POSITIVE_INFINITY,
      );
      const remaining = Math.max(0, deadline - Date.now());

      const expire = (error: NodeRenderError): void => {
        timedOut = true;
        const pendingIndex = this.pendingJobs.indexOf(pending);
        if (pendingIndex >= 0) {
          this.pendingJobs.splice(pendingIndex, 1);
        }
        if (!settled) {
          settled = true;
          reject(error);
        }
        controller.abort(error);
        timeoutHandler?.();
      };

      const timeout = setTimeout(() => {
        expire(
          new NodeRenderError(NodeRenderErrorCode.Timeout, "Render deadline exceeded", {
            stage: this.pendingJobs.includes(pending) ? "admission" : "render",
            retryable: true,
          }),
        );
      }, remaining);
      const abortFromCaller = (): void => {
        expire(
          new NodeRenderError(NodeRenderErrorCode.Aborted, "Render operation aborted", {
            stage: this.pendingJobs.includes(pending) ? "admission" : "render",
            retryable: true,
            cause: context.signal?.reason,
          }),
        );
      };
      const control: JobControl<T> = {
        operation: { signal: controller.signal, deadline },
        isTimedOut: (): boolean => timedOut,
        setTimeoutHandler: (handler: () => void): void => {
          timeoutHandler = handler;
          if (timedOut) {
            handler();
          }
        },
        resolve: (value: T | PromiseLike<T>): void => {
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        reject: (error: unknown): void => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        },
        clearTimeout: (): void => {
          clearTimeout(timeout);
          context.signal?.removeEventListener("abort", abortFromCaller);
        },
      };
      context.signal?.addEventListener("abort", abortFromCaller, { once: true });
      pending = {
        start: (): void => {
          if (!timedOut && Date.now() < deadline) {
            void this.executeManaged(job, control);
          } else if (!timedOut) {
            expire(
              new NodeRenderError(NodeRenderErrorCode.Timeout, "Render deadline exceeded", {
                stage: "admission",
                retryable: true,
              }),
            );
            this.finishJob();
          }
        },
        reject: (error: NodeRenderError): void => {
          control.clearTimeout();
          control.reject(error);
        },
      };
      if (this.activeJobs < this.concurrency) {
        this.activeJobs += 1;
        pending.start();
        return;
      }
      this.pendingJobs.push(pending);
    });
  }

  warmup(context: OperationContext = {}): Promise<void> {
    return this.run(async () => undefined, context);
  }

  close(): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    this.closed = true;
    const closeError = new NodeRenderError(NodeRenderErrorCode.Closed, "Render runtime is closing");
    for (const pending of this.pendingJobs.splice(0)) {
      pending.reject(closeError);
    }
    this.closePromise = this.finishClose();
    return this.closePromise;
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.close();
  }

  private async executeManaged<T>(
    job: PuppeteerRenderJob<T>,
    control: JobControl<T>,
  ): Promise<void> {
    let browser: BrowserHandle | undefined;
    let context: BrowserContext | undefined;
    let contextClosePromise: Promise<void> | undefined;
    let outcome: JobOutcome<T> | undefined;

    const closeContext = (): Promise<void> => {
      if (context === undefined) {
        return Promise.resolve();
      }
      contextClosePromise ??= cleanupWithDeadline(
        context.close(),
        this.cleanupTimeoutMs,
        async () => {
          await browser?.forceClose();
          this.browserPromise = undefined;
        },
      );
      return contextClosePromise;
    };
    control.setTimeoutHandler(() => {
      // Browser operations normally reject as soon as their context closes.
      // Keep the queue slot until the operation and this cleanup both settle.
      void closeContext().catch(() => undefined);
    });

    try {
      browser = await this.getBrowser(control.operation);
      if (control.isTimedOut()) {
        return;
      }
      context = await raceWithSignal(
        browser.createBrowserContext(this.contextOptions),
        control.operation.signal,
      );
      if (control.isTimedOut()) {
        return;
      }
      outcome = {
        ok: true,
        value: await raceWithSignal(job(context, control.operation), control.operation.signal),
      };
    } catch (error) {
      outcome = { ok: false, error };
    } finally {
      control.clearTimeout();
      try {
        await closeContext();
      } catch (error) {
        if (outcome?.ok !== false) {
          outcome = { ok: false, error };
        }
      } finally {
        this.finishJob();
      }
    }

    if (control.isTimedOut() || outcome === undefined) {
      return;
    }
    if (outcome.ok) {
      control.resolve(outcome.value);
    } else {
      control.reject(
        normalizeNodeRenderError(
          outcome.error,
          NodeRenderErrorCode.RenderFailed,
          "Browser rendering failed",
          "render",
          true,
        ),
      );
    }
  }

  private getBrowser(operation: PuppeteerOperationContext): Promise<BrowserHandle> {
    if (this.browserPromise === undefined) {
      let tracked: Promise<BrowserHandle>;
      const launchController = new AbortController();
      const launchDeadline = Date.now() + this.launchTimeoutMs;
      const launchOperation: PuppeteerOperationContext = {
        signal: launchController.signal,
        deadline: launchDeadline,
      };
      const launchTimeout = setTimeout(() => {
        launchController.abort(
          new NodeRenderError(NodeRenderErrorCode.Timeout, "Browser launch deadline exceeded", {
            stage: "launch",
            retryable: true,
          }),
        );
      }, this.launchTimeoutMs);
      const launched = this.launcher.launch(this.launchOptions, launchOperation);
      void launched.then(
        async (browser) => {
          if (launchController.signal.aborted) {
            await browser.forceClose();
          }
          return undefined;
        },
        () => undefined,
      );
      tracked = raceWithSignal(launched, launchController.signal)
        .then((browser) => {
          clearTimeout(launchTimeout);
          browser.on("disconnected", () => {
            if (this.browserPromise === tracked) {
              this.browserPromise = undefined;
            }
          });
          return browser;
        })
        .catch((error: unknown) => {
          clearTimeout(launchTimeout);
          if (this.browserPromise === tracked) {
            this.browserPromise = undefined;
          }
          throw normalizeNodeRenderError(
            error,
            NodeRenderErrorCode.BrowserFailed,
            "Chromium launch failed",
            "launch",
            true,
          );
        });
      this.browserPromise = tracked;
    }
    return raceWithSignal(this.browserPromise, operation.signal);
  }

  private finishJob(): void {
    this.activeJobs -= 1;
    if (!this.closed) {
      const next = this.pendingJobs.shift();
      if (next !== undefined) {
        this.activeJobs += 1;
        next.start();
      }
    }
    if (this.activeJobs === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private async finishClose(): Promise<void> {
    await this.waitForIdle();
    const browserPromise = this.browserPromise;
    if (browserPromise === undefined) {
      return;
    }
    let browser: BrowserHandle;
    try {
      browser = await browserPromise;
    } catch {
      return;
    }
    if (!browser.connected) {
      return;
    }
    try {
      await cleanupWithDeadline(browser.close(), this.cleanupTimeoutMs, () => browser.forceClose());
    } catch (error) {
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.CloseFailed,
        "Chromium close failed",
        "browser_close",
        true,
      );
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.activeJobs === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }
}

/**
 * Default launcher used by the Node composition helper.
 */
export class PuppeteerBrowserLauncher implements BrowserLauncher {
  async launch(
    options: LaunchOptions,
    operation: PuppeteerOperationContext,
  ): Promise<BrowserHandle> {
    const timeout = Math.max(1, operation.deadline - Date.now());
    try {
      const { launch: launchPuppeteer } = await import("puppeteer");
      const browser = await raceWithSignal(
        launchPuppeteer({ ...options, timeout: Math.min(options.timeout ?? timeout, timeout) }),
        operation.signal,
      );
      return new PuppeteerBrowserHandle(browser);
    } catch (error) {
      if (isMissingBrowserError(error)) {
        throw new NodeRenderError(
          NodeRenderErrorCode.BrowserBinaryMissing,
          "Chromium executable is unavailable",
          { stage: "launch", retryable: false, cause: error },
        );
      }
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.BrowserFailed,
        "Chromium launch failed",
        "launch",
        true,
      );
    }
  }
}

class PuppeteerBrowserHandle implements BrowserHandle {
  private readonly browser: Browser;

  constructor(browser: Browser) {
    this.browser = browser;
  }

  get connected(): boolean {
    return this.browser.connected;
  }

  createBrowserContext(options?: BrowserContextOptions): Promise<BrowserContext> {
    return this.browser.createBrowserContext(options);
  }

  close(): Promise<void> {
    return this.browser.close();
  }

  async forceClose(): Promise<void> {
    this.browser.process()?.kill("SIGKILL");
    try {
      await this.browser.disconnect();
    } catch {
      // The transport may already be gone after a forced process kill.
    }
  }

  on(event: "disconnected", handler: () => void): void {
    this.browser.on(event, handler);
  }
}

function raceWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(abortReason(signal));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      signal.removeEventListener("abort", onAbort);
      reject(abortReason(signal));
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

function abortReason(signal: AbortSignal): unknown {
  return (
    signal.reason ??
    new NodeRenderError(NodeRenderErrorCode.Aborted, "Render operation aborted", {
      stage: "render",
      retryable: true,
    })
  );
}

function cleanupWithDeadline(
  cleanup: Promise<void>,
  timeoutMs: number,
  forceCleanup: () => Promise<void>,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      void forceCleanup().catch(() => undefined);
      reject(
        new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "Cleanup deadline exceeded", {
          stage: "context_cleanup",
          retryable: true,
        }),
      );
    }, timeoutMs);
    void cleanup.then(
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve();
        }
        return undefined;
      },
      (error: unknown) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(error);
        }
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

function validatePositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be positive`);
  }
}

function isMissingBrowserError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.message.includes("Could not find Chrome") ||
    error.message.includes("Browser was not found") ||
    error.message.includes("executable doesn't exist")
  );
}
