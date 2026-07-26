import type { Browser, BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";
import {
  OperationDeadlineExceededError,
  OperationErrorCode,
  OperationShutdownError,
  isOperationError,
  type OperationContext,
} from "slackmark";

import {
  isNodeRenderError,
  NodeRenderError,
  NodeRenderErrorCode,
  normalizeNodeRenderError,
} from "./errors.js";
import {
  assertNodeMethod,
  invalidNodeOptions,
  snapshotNodeOptions,
  snapshotOpenNodeOptions,
} from "./node-options.js";
import { OperationScope, operationReason, raceWithContext } from "./operation-control.js";
import type { NodeWorkStatus } from "./status.js";

const DEFAULT_CONCURRENCY = 2;
const DEFAULT_MAX_QUEUE_SIZE = 32;
const INTERNAL_LAUNCH_TIMEOUT_MS = 10_000;
const INTERNAL_CLEANUP_TIMEOUT_MS = 2_000;
const DENY_NETWORK_PROXY = "http://127.0.0.1:9";

export type CloseBehavior = "drain" | "cancel";

export type WorkQueueStatus = NodeWorkStatus;

export type PuppeteerRenderJob<T> = (
  context: BrowserContext,
  operation: OperationContext,
) => Promise<T>;

export interface BrowserHandle {
  readonly connected: boolean;
  createBrowserContext(options?: BrowserContextOptions): Promise<BrowserContext>;
  close(): Promise<void>;
  forceClose(): Promise<void>;
  on(event: "disconnected", handler: () => void): void;
}

export interface BrowserLauncher {
  launch(options: LaunchOptions, operation: OperationContext): Promise<BrowserHandle>;
}

export interface RenderRuntime {
  run<T>(job: PuppeteerRenderJob<T>, operation: OperationContext): Promise<T>;
  warmup(operation: OperationContext): Promise<void>;
  close(operation: OperationContext, behavior?: CloseBehavior): Promise<void>;
  status(): WorkQueueStatus;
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
  private currentBrowser: BrowserHandle | undefined;
  private launchController: AbortController | undefined;
  private readonly launchWaiters: Set<OperationScope>;
  private launchPending: boolean;
  private launchAbandoned: boolean;
  private launchError: unknown;
  private forceCloseBrowser: BrowserHandle | undefined;
  private forceClosePromise: Promise<void> | undefined;
  private closePromise: Promise<void> | undefined;
  private closeBehavior: CloseBehavior | undefined;
  private accepting: boolean;

  constructor(options: PuppeteerRenderRuntimeOptions) {
    const validated = snapshotNodeOptions(
      options,
      ["launcher", "launchOptions", "concurrency", "maxQueueSize"],
      "PuppeteerRenderRuntime",
    );
    assertNodeMethod(validated.launcher, "launch", "BrowserLauncher");
    const launchOptions =
      validated.launchOptions === undefined
        ? undefined
        : snapshotOpenNodeOptions(validated.launchOptions, "Puppeteer launchOptions");
    this.launcher = validated.launcher;
    this.launchOptions = {
      headless: "shell",
      ...launchOptions,
    };
    this.concurrency = validated.concurrency ?? DEFAULT_CONCURRENCY;
    this.maxQueueSize = validated.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE;
    this.contextOptions = {
      proxyServer: DENY_NETWORK_PROXY,
      proxyBypassList: ["<-loopback>"],
      downloadBehavior: { policy: "deny" },
    };
    this.pendingJobs = [];
    this.activeScopes = new Set();
    this.idleResolvers = [];
    this.activeJobs = 0;
    this.browserPromise = undefined;
    this.currentBrowser = undefined;
    this.launchController = undefined;
    this.launchWaiters = new Set();
    this.launchPending = false;
    this.launchAbandoned = false;
    this.launchError = undefined;
    this.forceCloseBrowser = undefined;
    this.forceClosePromise = undefined;
    this.closePromise = undefined;
    this.closeBehavior = undefined;
    this.accepting = true;

    validatePositiveInteger(this.concurrency, "concurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxQueueSize");
  }

  run<T>(job: PuppeteerRenderJob<T>, operation: OperationContext): Promise<T> {
    if (!this.accepting) {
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
      const scope = new OperationScope(operation, "render");
      let pending: PendingJob;
      const abortWhileQueued = (): void => {
        const index = this.pendingJobs.indexOf(pending);
        if (index >= 0) {
          this.pendingJobs.splice(index, 1);
          pending.reject(operationReason(requireSignal(scope.context)));
        }
      };
      pending = {
        start: (): void => {
          scope.context.signal?.removeEventListener("abort", abortWhileQueued);
          this.activeScopes.add(scope);
          this.startUnderlying(job, scope, resolve, reject);
        },
        reject: (error: unknown): void => {
          scope.context.signal?.removeEventListener("abort", abortWhileQueued);
          scope.cleanup();
          reject(error);
        },
      };
      if (scope.context.signal?.aborted === true) {
        pending.reject(operationReason(requireSignal(scope.context)));
        return;
      }
      if (this.activeJobs < this.concurrency) {
        this.activeJobs += 1;
        pending.start();
        return;
      }
      scope.context.signal?.addEventListener("abort", abortWhileQueued, { once: true });
      this.pendingJobs.push(pending);
    });
  }

  warmup(operation: OperationContext): Promise<void> {
    return this.run(async () => undefined, operation);
  }

  close(operation: OperationContext, behavior: CloseBehavior = "cancel"): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    const closeScope = new OperationScope(operation, "browser_close");
    this.accepting = false;
    this.closeBehavior = behavior;
    if (behavior === "cancel") {
      const shutdown = new OperationShutdownError("render");
      for (const pending of this.pendingJobs.splice(0)) {
        pending.reject(shutdown);
      }
      for (const scope of this.activeScopes) {
        scope.abortForShutdown("render");
      }
      this.abandonLaunch(shutdown);
    }
    this.closePromise = this.finishClose(closeScope.context).finally(() => {
      closeScope.cleanup();
    });
    return this.closePromise;
  }

  status(): WorkQueueStatus {
    return Object.freeze({
      accepting: this.accepting,
      active: this.activeJobs,
      queued: this.pendingJobs.length,
      retainedBytes: 0,
    });
  }

  private startUnderlying<T>(
    job: PuppeteerRenderJob<T>,
    scope: OperationScope,
    resolve: (value: T | PromiseLike<T>) => void,
    reject: (error: unknown) => void,
  ): void {
    const underlying = this.executeUnderlying(job, scope);
    void scope.race(underlying).then(resolve, reject);
    void underlying.then(
      () => {
        this.finishUnderlying(scope);
        return undefined;
      },
      () => {
        this.finishUnderlying(scope);
        return undefined;
      },
    );
  }

  private async executeUnderlying<T>(
    job: PuppeteerRenderJob<T>,
    scope: OperationScope,
  ): Promise<T> {
    let browser: BrowserHandle | undefined;
    let context: BrowserContext | undefined;
    let contextClosePromise: Promise<void> | undefined;
    let contextCleanupPromise: Promise<void> | undefined;
    let outcome:
      | { readonly ok: true; readonly value: T }
      | { readonly ok: false; readonly error: unknown };
    const closeContext = (): Promise<void> => {
      if (context === undefined) {
        return Promise.resolve();
      }
      contextClosePromise ??= Promise.resolve().then(() => (context as BrowserContext).close());
      return contextClosePromise;
    };
    const cleanupContext = (): Promise<void> => {
      contextCleanupPromise ??= cleanupWithDeadline(closeContext(), async () => {
        await this.forceCloseBrowserOnce(browser);
      });
      return contextCleanupPromise;
    };
    const requestContextClose = (): void => {
      if (context !== undefined) {
        void cleanupContext().catch(() => undefined);
      }
    };
    scope.context.signal?.addEventListener("abort", requestContextClose, { once: true });

    try {
      browser = await this.getBrowser(scope);
      throwIfContextEnded(scope.context);
      try {
        context = await browser.createBrowserContext(this.contextOptions);
      } catch (error) {
        if (isBrowserDisconnected(error)) {
          throw error;
        }
        throw new NodeRenderError(
          NodeRenderErrorCode.ContextFailed,
          "Browser context creation failed",
          {
            stage: "context_create",
            retryable: true,
            cause: error,
          },
        );
      }
      throwIfContextEnded(scope.context);
      outcome = {
        ok: true,
        value: await Promise.resolve().then(() => job(context as BrowserContext, scope.context)),
      };
    } catch (error) {
      if (scope.context.signal?.aborted === true) {
        outcome = {
          ok: false,
          error: operationReason(requireSignal(scope.context)),
        };
      } else if (isBrowserDisconnected(error)) {
        outcome = {
          ok: false,
          error: new NodeRenderError(
            NodeRenderErrorCode.BrowserDisconnected,
            "Chromium disconnected during rendering",
            { stage: "browser", retryable: true, cause: error },
          ),
        };
      } else {
        outcome = {
          ok: false,
          error: normalizeNodeRenderError(
            error,
            NodeRenderErrorCode.RenderFailed,
            "Browser rendering failed",
            "render",
            true,
          ),
        };
      }
    }

    scope.context.signal?.removeEventListener("abort", requestContextClose);
    if (context !== undefined) {
      try {
        await cleanupContext();
      } catch (cleanupError) {
        if (
          outcome.ok ||
          (isNodeRenderError(cleanupError) && cleanupError.stage === "browser_cleanup")
        ) {
          outcome = { ok: false, error: cleanupError };
        }
      }
    }
    if (outcome.ok) {
      return outcome.value;
    }
    throw outcome.error;
  }

  private finishUnderlying(scope: OperationScope): void {
    scope.cleanup();
    this.activeScopes.delete(scope);
    this.activeJobs -= 1;
    const next = this.pendingJobs.shift();
    if (next !== undefined && this.closeBehavior !== "cancel") {
      this.activeJobs += 1;
      next.start();
    } else if (next !== undefined) {
      next.reject(new OperationShutdownError("render"));
    }
    if (this.activeJobs === 0 && this.pendingJobs.length === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private getBrowser(scope: OperationScope): Promise<BrowserHandle> {
    if (this.browserPromise !== undefined) {
      if (this.launchPending) {
        this.launchWaiters.add(scope);
        if (this.launchError !== undefined) {
          scope.abort(this.launchError);
        }
      }
      return this.browserPromise;
    }
    this.forceCloseBrowser = undefined;
    this.forceClosePromise = undefined;
    this.launchPending = true;
    this.launchAbandoned = false;
    this.launchError = undefined;
    this.launchWaiters.add(scope);
    const launchController = new AbortController();
    this.launchController = launchController;
    const deadlineMs = Date.now() + INTERNAL_LAUNCH_TIMEOUT_MS;
    const launchOperation: OperationContext = {
      signal: launchController.signal,
      deadlineMs,
    };
    const timeout = setTimeout(() => {
      const error = new NodeRenderError(
        NodeRenderErrorCode.BrowserFailed,
        "Chromium launch deadline exceeded",
        {
          stage: "browser_launch",
          retryable: true,
        },
      );
      this.abandonLaunch(error);
    }, INTERNAL_LAUNCH_TIMEOUT_MS);
    const launched = Promise.resolve().then(() =>
      this.launcher.launch(this.launchOptions, launchOperation),
    );
    let tracked: Promise<BrowserHandle>;
    tracked = Promise.resolve(launched)
      .then(async (browser) => {
        clearTimeout(timeout);
        this.launchPending = false;
        this.launchWaiters.clear();
        if (this.launchAbandoned || !this.accepting) {
          await this.forceCloseHandleOnce(browser);
          if (this.browserPromise === tracked) {
            this.browserPromise = undefined;
          }
          return browser;
        }
        this.currentBrowser = browser;
        browser.on("disconnected", () => {
          if (this.browserPromise === tracked) {
            this.browserPromise = undefined;
            this.currentBrowser = undefined;
          }
        });
        return browser;
      })
      .catch((error: unknown) => {
        clearTimeout(timeout);
        this.launchPending = false;
        this.launchWaiters.clear();
        if (this.browserPromise === tracked) {
          this.browserPromise = undefined;
        }
        throw normalizeNodeRenderError(
          error,
          NodeRenderErrorCode.BrowserFailed,
          "Chromium launch failed",
          "browser_launch",
          true,
        );
      });
    this.browserPromise = tracked;
    return tracked;
  }

  private async finishClose(operation: OperationContext): Promise<void> {
    try {
      await raceWithContext(this.waitForIdle(), operation);
    } catch (error) {
      this.closeBehavior = "cancel";
      const shutdown = new OperationShutdownError("render");
      for (const pending of this.pendingJobs.splice(0)) {
        pending.reject(shutdown);
      }
      for (const scope of this.activeScopes) {
        scope.abortForShutdown("render");
      }
      await this.forceCloseBrowserOnce();
      throw error;
    }
    const browserPromise = this.browserPromise;
    if (browserPromise === undefined) {
      return;
    }
    let browser: BrowserHandle;
    try {
      browser = await raceWithContext(browserPromise, operation);
    } catch (error) {
      if (isOperationError(error) && error.code === OperationErrorCode.Shutdown) {
        return;
      }
      await this.forceCloseBrowserOnce();
      throw error;
    }
    if (!browser.connected) {
      return;
    }
    try {
      await raceWithContext(
        cleanupWithDeadline(browser.close(), () => this.forceCloseBrowserOnce(browser)),
        operation,
      );
    } catch (error) {
      await this.forceCloseBrowserOnce(browser);
      if (isOperationError(error)) {
        throw error;
      }
      throw new NodeRenderError(NodeRenderErrorCode.CloseFailed, "Chromium close failed", {
        stage: "browser_close",
        retryable: true,
        cause: error,
      });
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.activeJobs === 0 && this.pendingJobs.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private forceCloseBrowserOnce(browser?: BrowserHandle): Promise<void> {
    if (this.launchPending) {
      this.abandonLaunch(new OperationShutdownError("browser_close"));
      return Promise.resolve();
    }
    if (browser !== undefined) {
      return this.forceCloseHandleOnce(browser);
    }
    const browserPromise = this.browserPromise;
    return browserPromise === undefined
      ? Promise.resolve()
      : browserPromise.then(
          (handle) => this.forceCloseHandleOnce(handle),
          () => undefined,
        );
  }

  private abandonLaunch(error: unknown): void {
    if (!this.launchPending) {
      return;
    }
    this.launchAbandoned = true;
    this.launchError = error;
    this.launchController?.abort(error);
    for (const waiter of this.launchWaiters) {
      waiter.abort(error);
    }
  }

  private forceCloseHandleOnce(browser: BrowserHandle): Promise<void> {
    if (this.currentBrowser === browser) {
      this.currentBrowser = undefined;
      this.browserPromise = undefined;
    }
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
 * The Puppeteer entry point, injected so the orphan guard below can be exercised without
 * a real Chromium. The default imports `puppeteer` on first launch, not at construction.
 */
export type PuppeteerLaunch = (options: LaunchOptions) => Promise<BrowserHandle>;

async function importPuppeteerAndLaunch(options: LaunchOptions): Promise<BrowserHandle> {
  const { launch } = await import("puppeteer");
  return new PuppeteerBrowserHandle(await launch(options));
}

export class PuppeteerBrowserLauncher implements BrowserLauncher {
  private readonly launchBrowser: PuppeteerLaunch;

  constructor(launchBrowser: PuppeteerLaunch = importPuppeteerAndLaunch) {
    this.launchBrowser = launchBrowser;
  }

  async launch(options: LaunchOptions, operation: OperationContext): Promise<BrowserHandle> {
    const deadlineMs = operation.deadlineMs ?? Date.now() + INTERNAL_LAUNCH_TIMEOUT_MS;
    const timeout = Math.max(1, deadlineMs - Date.now());
    try {
      // `operation.signal` is deliberately not handed to Puppeteer. The launch is shared,
      // so one caller's abort must not kill a browser other callers are waiting on; the
      // runtime decides when a launch is abandoned and this method races that decision.
      const launching = this.launchBrowser({
        ...options,
        timeout: Math.min(options.timeout ?? timeout, timeout),
      });
      try {
        return await raceWithContext(launching, operation);
      } catch (error) {
        // Losing the race abandons the launch, but Chromium is already starting and this
        // is the only reference to it. Kill whatever it produces before reporting the
        // failure, so a cancelled cold start cannot leave a live browser behind and so
        // the runtime — which awaits this promise before finishing `close()` — cannot
        // report `closed` while a browser is still coming up.
        await launching.then(
          (handle) => handle.forceClose().catch(() => undefined),
          () => undefined,
        );
        throw error;
      }
    } catch (error) {
      if (isMissingBrowserError(error)) {
        throw new NodeRenderError(
          NodeRenderErrorCode.BrowserBinaryMissing,
          "Chromium executable is unavailable",
          { stage: "browser_launch", retryable: false, cause: error },
        );
      }
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.BrowserFailed,
        "Chromium launch failed",
        "browser_launch",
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
  forceCleanup: () => Promise<void>,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    // Graceful cleanup can land while the forced teardown it triggered is still
    // running. The resource is released either way, so a late success resolves
    // rather than reporting a healthy render as a cleanup failure.
    let closedGracefully = false;
    const timeout = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      void forceCleanup().then(() => {
        if (closedGracefully) {
          resolve();
          return undefined;
        }
        reject(
          new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "Cleanup deadline exceeded", {
            stage: "context_cleanup",
            retryable: true,
          }),
        );
        return undefined;
      }, reject);
    }, INTERNAL_CLEANUP_TIMEOUT_MS);
    void cleanup.then(
      () => {
        closedGracefully = true;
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
          void forceCleanup().then(() => {
            reject(
              new NodeRenderError(
                NodeRenderErrorCode.CleanupFailed,
                "Browser context cleanup failed",
                {
                  stage: "context_cleanup",
                  retryable: true,
                  cause: error,
                },
              ),
            );
            return undefined;
          }, reject);
        }
        return undefined;
      },
    );
  });
}

function throwIfContextEnded(operation: OperationContext): void {
  if (operation.signal?.aborted === true) {
    throw operationReason(operation.signal);
  }
  if (operation.deadlineMs !== undefined && Date.now() >= operation.deadlineMs) {
    throw new OperationDeadlineExceededError("render");
  }
}

function requireSignal(operation: OperationContext): AbortSignal {
  if (operation.signal === undefined) {
    throw new OperationShutdownError("operation");
  }
  return operation.signal;
}

function isBrowserDisconnected(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes("disconnected") ||
      error.message.includes("Target closed") ||
      error.message.includes("Connection closed"))
  );
}

function validatePositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw invalidNodeOptions(`${name} must be a positive integer`);
  }
}

function validateNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw invalidNodeOptions(`${name} must be a non-negative integer`);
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
