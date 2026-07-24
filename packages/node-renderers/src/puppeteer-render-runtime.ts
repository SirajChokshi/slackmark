import { launch as launchPuppeteer } from "puppeteer";
import type { BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";

import { NodeRenderError, NodeRenderErrorCode, normalizeNodeRenderError } from "./errors.js";

const DEFAULT_CONCURRENCY = 2;
const DEFAULT_MAX_QUEUE_SIZE = 32;
const DEFAULT_TIMEOUT_MS = 10_000;
const DENY_NETWORK_PROXY = "http://127.0.0.1:9";

export const NetworkPolicy = {
  Allow: "allow",
  Deny: "deny",
} as const;

export type NetworkPolicy = (typeof NetworkPolicy)[keyof typeof NetworkPolicy];

type BrowserRenderJob<T> = (context: BrowserContext) => Promise<T>;

/**
 * Narrow browser process boundary returned by {@link BrowserLauncher}.
 */
export interface BrowserHandle {
  readonly connected: boolean;
  createBrowserContext(options?: BrowserContextOptions): Promise<BrowserContext>;
  close(): Promise<void>;
  on(event: "disconnected", handler: () => void): void;
}

/**
 * Injectable browser-launch boundary.
 */
export interface BrowserLauncher {
  launch(options: LaunchOptions): Promise<BrowserHandle>;
}

/**
 * Shared execution boundary used by byte renderers.
 */
export interface RenderRuntime {
  run<T>(job: BrowserRenderJob<T>): Promise<T>;
  close(): Promise<void>;
}

export interface PuppeteerRenderRuntimeOptions {
  readonly launcher: BrowserLauncher;
  readonly launchOptions?: LaunchOptions | undefined;
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
  readonly timeoutMs?: number | undefined;
  readonly networkPolicy?: NetworkPolicy | undefined;
}

interface PendingJob {
  start(): void;
  reject(error: NodeRenderError): void;
}

interface JobControl<T> {
  isTimedOut(): boolean;
  setTimeoutHandler(handler: () => void): void;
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
  private readonly timeoutMs: number;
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
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.contextOptions =
      (options.networkPolicy ?? NetworkPolicy.Deny) === NetworkPolicy.Deny
        ? {
            proxyServer: DENY_NETWORK_PROXY,
            // Chromium bypasses loopback implicitly unless this special token removes it.
            proxyBypassList: ["<-loopback>"],
          }
        : {};
    this.pendingJobs = [];
    this.idleResolvers = [];
    this.activeJobs = 0;
    this.browserPromise = undefined;
    this.closePromise = undefined;
    this.closed = false;

    validatePositiveInteger(this.concurrency, "concurrency");
    validateNonNegativeInteger(this.maxQueueSize, "maxQueueSize");
    validatePositiveFinite(this.timeoutMs, "timeoutMs");
  }

  run<T>(job: BrowserRenderJob<T>): Promise<T> {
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

    return new Promise<T>((resolve, reject) => {
      let pending: PendingJob;
      let timeoutHandler: (() => void) | undefined;
      let timedOut = false;
      let settled = false;

      const timeout = setTimeout(() => {
        timedOut = true;
        const pendingIndex = this.pendingJobs.indexOf(pending);
        if (pendingIndex >= 0) {
          this.pendingJobs.splice(pendingIndex, 1);
        }
        if (!settled) {
          settled = true;
          reject(
            new NodeRenderError(
              NodeRenderErrorCode.Timeout,
              `Render timed out after ${String(this.timeoutMs)}ms`,
            ),
          );
        }
        timeoutHandler?.();
      }, this.timeoutMs);
      const control: JobControl<T> = {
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
        },
      };
      pending = {
        start: (): void => {
          if (!timedOut) {
            void this.executeManaged(job, control);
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

  private async executeManaged<T>(job: BrowserRenderJob<T>, control: JobControl<T>): Promise<void> {
    let context: BrowserContext | undefined;
    let contextClosePromise: Promise<void> | undefined;
    let outcome: JobOutcome<T> | undefined;

    const closeContext = (): Promise<void> => {
      if (context === undefined) {
        return Promise.resolve();
      }
      contextClosePromise ??= context.close();
      return contextClosePromise;
    };
    control.setTimeoutHandler(() => {
      // Browser operations normally reject as soon as their context closes.
      // Keep the queue slot until the operation and this cleanup both settle.
      void closeContext().catch(() => undefined);
    });

    try {
      const browser = await this.getBrowser();
      if (control.isTimedOut()) {
        return;
      }
      context = await browser.createBrowserContext(this.contextOptions);
      if (control.isTimedOut()) {
        return;
      }
      outcome = { ok: true, value: await job(context) };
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
        ),
      );
    }
  }

  private getBrowser(): Promise<BrowserHandle> {
    if (this.browserPromise === undefined) {
      let tracked: Promise<BrowserHandle>;
      tracked = this.launcher
        .launch(this.launchOptions)
        .then((browser) => {
          browser.on("disconnected", () => {
            if (this.browserPromise === tracked) {
              this.browserPromise = undefined;
            }
          });
          return browser;
        })
        .catch((error: unknown) => {
          if (this.browserPromise === tracked) {
            this.browserPromise = undefined;
          }
          throw normalizeNodeRenderError(
            error,
            NodeRenderErrorCode.BrowserFailed,
            "Chromium launch failed",
          );
        });
      this.browserPromise = tracked;
    }
    return this.browserPromise;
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
      await browser.close();
    } catch (error) {
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.BrowserFailed,
        "Chromium close failed",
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
  launch(options: LaunchOptions): Promise<BrowserHandle> {
    return launchPuppeteer(options);
  }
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
