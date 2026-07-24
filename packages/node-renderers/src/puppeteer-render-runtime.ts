import type { Browser, BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";
import { OperationError, OperationShutdownError, type OperationControl } from "slackmark";

import { NodeRenderError, NodeRenderErrorCode, normalizeNodeRenderError } from "./errors.js";
import { OperationScope, raceWithControl } from "./operation-control.js";

const DEFAULT_CONCURRENCY = 2;
const DEFAULT_MAX_QUEUE_SIZE = 32;
const INTERNAL_LAUNCH_TIMEOUT_MS = 10_000;
const INTERNAL_CLEANUP_TIMEOUT_MS = 2_000;
const DENY_NETWORK_PROXY = "http://127.0.0.1:9";

export type PuppeteerRenderJob<T> = (
  context: BrowserContext,
  control: OperationControl,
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
  launch(options: LaunchOptions, control: OperationControl): Promise<BrowserHandle>;
}

/**
 * Shared execution boundary used by byte renderers.
 */
export interface RenderRuntime {
  run<T>(job: PuppeteerRenderJob<T>, control: OperationControl): Promise<T>;
  warmup(control: OperationControl): Promise<void>;
  close(control: OperationControl): Promise<void>;
}

export interface PuppeteerRenderRuntimeOptions {
  readonly launcher: BrowserLauncher;
  readonly launchOptions?: LaunchOptions | undefined;
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
}

interface PendingJob {
  start(): void;
  reject(error: unknown): void;
}

type JobOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

/**
 * Lazy reusable Puppeteer browser with isolated contexts and a bounded FIFO queue.
 */
export class PuppeteerRenderRuntime implements RenderRuntime {
  private readonly launcher: BrowserLauncher;
  private readonly launchOptions: LaunchOptions;
  private readonly concurrency: number;
  private readonly maxQueueSize: number;
  private readonly contextOptions: BrowserContextOptions;
  private readonly pendingJobs: PendingJob[];
  private readonly activeScopes: Set<OperationScope>;
  private readonly idleResolvers: Array<() => void>;
  private activeJobs: number;
  private browserPromise: Promise<BrowserHandle> | undefined;
  private launchController: AbortController | undefined;
  private forceCloseBrowser: BrowserHandle | undefined;
  private forceClosePromise: Promise<void> | undefined;
  private forceCloseRequested: boolean;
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
    this.contextOptions = {
      proxyServer: DENY_NETWORK_PROXY,
      // Chromium bypasses loopback implicitly unless this special token removes it.
      proxyBypassList: ["<-loopback>"],
      downloadBehavior: { policy: "deny" },
    };
    this.pendingJobs = [];
    this.activeScopes = new Set();
    this.idleResolvers = [];
    this.activeJobs = 0;
    this.browserPromise = undefined;
    this.launchController = undefined;
    this.forceCloseBrowser = undefined;
    this.forceClosePromise = undefined;
    this.forceCloseRequested = false;
    this.closePromise = undefined;
    this.closed = false;

    validatePositiveInteger(this.concurrency, "concurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxQueueSize");
  }

  run<T>(job: PuppeteerRenderJob<T>, control: OperationControl): Promise<T> {
    if (this.closed) {
      return Promise.reject(new OperationShutdownError("render_admission"));
    }
    if (this.activeJobs >= this.concurrency && this.pendingJobs.length >= this.maxQueueSize) {
      return Promise.reject(
        new NodeRenderError(
          NodeRenderErrorCode.QueueFull,
          `Render queue is full (max ${String(this.maxQueueSize)} pending)`,
          { stage: "admission", retryable: true },
        ),
      );
    }

    return new Promise<T>((resolve, reject) => {
      const scope = new OperationScope(control, "render");
      let pending: PendingJob;
      const abortWhileQueued = (): void => {
        const index = this.pendingJobs.indexOf(pending);
        if (index >= 0) {
          this.pendingJobs.splice(index, 1);
          pending.reject(requireOperationError(scope.control));
        }
      };
      pending = {
        start: (): void => {
          scope.control.signal?.removeEventListener("abort", abortWhileQueued);
          this.activeScopes.add(scope);
          void this.executeManaged(job, scope).then(resolve, reject);
        },
        reject: (error: unknown): void => {
          scope.control.signal?.removeEventListener("abort", abortWhileQueued);
          scope.cleanup();
          reject(error);
        },
      };
      if (scope.control.signal?.aborted === true) {
        pending.reject(requireOperationError(scope.control));
        return;
      }
      if (this.activeJobs < this.concurrency) {
        this.activeJobs += 1;
        pending.start();
        return;
      }
      scope.control.signal?.addEventListener("abort", abortWhileQueued, { once: true });
      this.pendingJobs.push(pending);
    });
  }

  warmup(control: OperationControl): Promise<void> {
    return this.run(async () => undefined, control);
  }

  close(control: OperationControl): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    const closeScope = new OperationScope(control, "browser_close");
    this.closed = true;
    const shutdownError = new OperationShutdownError("render");
    for (const pending of this.pendingJobs.splice(0)) {
      pending.reject(shutdownError);
    }
    for (const scope of this.activeScopes) {
      scope.abortForShutdown("render");
    }
    this.launchController?.abort(shutdownError);
    this.closePromise = this.finishClose(closeScope).finally(() => {
      closeScope.cleanup();
    });
    return this.closePromise;
  }

  private async executeManaged<T>(job: PuppeteerRenderJob<T>, scope: OperationScope): Promise<T> {
    let browser: BrowserHandle | undefined;
    let context: BrowserContext | undefined;
    let outcome: JobOutcome<T> | undefined;

    try {
      browser = await scope.race(this.getBrowser());
      context = await scope.race(browser.createBrowserContext(this.contextOptions));
      outcome = {
        ok: true,
        value: await scope.race(job(context, scope.control)),
      };
    } catch (error) {
      outcome = { ok: false, error };
    } finally {
      try {
        await this.cleanupContext(context, scope);
      } catch (error) {
        if (outcome?.ok !== false || !(outcome.error instanceof OperationError)) {
          outcome = { ok: false, error };
        }
      }
      scope.cleanup();
      this.activeScopes.delete(scope);
      this.finishJob();
    }

    if (outcome === undefined) {
      throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, "Browser rendering failed");
    }
    if (outcome.ok) {
      return outcome.value;
    }
    if (outcome.error instanceof OperationError) {
      throw outcome.error;
    }
    throw normalizeNodeRenderError(
      outcome.error,
      NodeRenderErrorCode.RenderFailed,
      "Browser rendering failed",
      "render",
      true,
    );
  }

  private async cleanupContext(
    context: BrowserContext | undefined,
    scope: OperationScope,
  ): Promise<void> {
    if (context === undefined) {
      return;
    }
    const cleanup = context.close();
    if (scope.control.signal?.aborted === true) {
      await cleanupWithDeadline(cleanup, undefined, async () => {
        await this.forceCloseBrowserOnce();
      });
      return;
    }
    await scope.race(
      cleanupWithDeadline(cleanup, scope.control.deadlineMs, async () => {
        await this.forceCloseBrowserOnce();
      }),
    );
  }

  private getBrowser(): Promise<BrowserHandle> {
    if (this.browserPromise !== undefined) {
      return this.browserPromise;
    }
    this.forceCloseBrowser = undefined;
    this.forceClosePromise = undefined;
    this.forceCloseRequested = false;
    const launchController = new AbortController();
    this.launchController = launchController;
    const launchDeadlineMs = Date.now() + INTERNAL_LAUNCH_TIMEOUT_MS;
    const launchControl: OperationControl = {
      signal: launchController.signal,
      deadlineMs: launchDeadlineMs,
    };
    const launchTimeout = setTimeout(() => {
      launchController.abort(
        new NodeRenderError(NodeRenderErrorCode.BrowserFailed, "Chromium launch failed", {
          stage: "launch",
          retryable: true,
        }),
      );
    }, INTERNAL_LAUNCH_TIMEOUT_MS);
    const launched = this.launcher.launch(this.launchOptions, launchControl);
    void launched.then(
      async (browser) => {
        if (this.forceCloseRequested || launchController.signal.aborted) {
          await this.forceCloseHandleOnce(browser);
        }
        return undefined;
      },
      () => undefined,
    );
    let tracked: Promise<BrowserHandle>;
    tracked = raceWithControl(launched, launchControl)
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
    return tracked;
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

  private async finishClose(closeScope: OperationScope): Promise<void> {
    try {
      await closeScope.race(this.waitForIdle());
      const browserPromise = this.browserPromise;
      if (browserPromise === undefined) {
        return;
      }
      let browser: BrowserHandle;
      try {
        browser = await closeScope.race(browserPromise);
      } catch (error) {
        if (error instanceof OperationShutdownError) {
          return;
        }
        if (error instanceof OperationError) {
          await this.forceCloseBrowserOnce();
          throw error;
        }
        return;
      }
      if (!browser.connected) {
        return;
      }
      try {
        await closeScope.race(
          cleanupWithDeadline(browser.close(), closeScope.control.deadlineMs, async () => {
            await this.forceCloseBrowserOnce();
          }),
        );
      } catch (error) {
        await this.forceCloseBrowserOnce();
        if (error instanceof OperationError) {
          throw error;
        }
        throw new NodeRenderError(NodeRenderErrorCode.CloseFailed, "Chromium close failed", {
          stage: "browser_close",
          retryable: true,
          cause: error,
        });
      }
    } catch (error) {
      if (error instanceof OperationError) {
        await this.forceCloseBrowserOnce();
      }
      throw error;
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

  private forceCloseBrowserOnce(): Promise<void> {
    this.forceCloseRequested = true;
    this.launchController?.abort(new OperationShutdownError("browser_close"));
    const browserPromise = this.browserPromise;
    if (browserPromise === undefined) {
      return Promise.resolve();
    }
    return browserPromise.then(
      (browser) => this.forceCloseHandleOnce(browser),
      () => undefined,
    );
  }

  private forceCloseHandleOnce(browser: BrowserHandle): Promise<void> {
    if (this.forceCloseBrowser !== browser || this.forceClosePromise === undefined) {
      this.forceCloseBrowser = browser;
      this.forceClosePromise = browser.forceClose().catch((error: unknown) => {
        throw new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "Browser cleanup failed", {
          stage: "browser_cleanup",
          retryable: true,
          cause: error,
        });
      });
    }
    return this.forceClosePromise;
  }
}

/**
 * Default launcher used by the Node composition helper.
 */
export class PuppeteerBrowserLauncher implements BrowserLauncher {
  async launch(options: LaunchOptions, control: OperationControl): Promise<BrowserHandle> {
    const deadlineMs = control.deadlineMs ?? Date.now() + INTERNAL_LAUNCH_TIMEOUT_MS;
    const timeout = Math.max(1, deadlineMs - Date.now());
    try {
      const { launch: launchPuppeteer } = await import("puppeteer");
      const browser = await raceWithControl(
        launchPuppeteer({ ...options, timeout: Math.min(options.timeout ?? timeout, timeout) }),
        control,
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

function cleanupWithDeadline(
  cleanup: Promise<void>,
  operationDeadlineMs: number | undefined,
  forceCleanup: () => Promise<void>,
): Promise<void> {
  const deadlineMs = Math.min(
    Date.now() + INTERNAL_CLEANUP_TIMEOUT_MS,
    operationDeadlineMs ?? Number.POSITIVE_INFINITY,
  );
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(
      () => {
        if (settled) {
          return;
        }
        settled = true;
        void forceCleanup().then(() => {
          reject(
            new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "Cleanup deadline exceeded", {
              stage: "context_cleanup",
              retryable: true,
            }),
          );
          return undefined;
        }, reject);
      },
      Math.max(0, deadlineMs - Date.now()),
    );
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

function requireOperationError(control: OperationControl): OperationError {
  const signal = control.signal;
  if (signal?.aborted === true && signal.reason instanceof OperationError) {
    return signal.reason;
  }
  return new OperationShutdownError("render");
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
