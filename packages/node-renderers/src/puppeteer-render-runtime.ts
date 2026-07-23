import { launch as launchPuppeteer } from "puppeteer";
import type { Browser, BrowserContext, BrowserContextOptions, LaunchOptions } from "puppeteer";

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

export type BrowserRenderJob<T> = (context: BrowserContext) => Promise<T>;

/**
 * Injectable browser-launch boundary.
 */
export interface BrowserLauncher {
  launch(options: LaunchOptions): Promise<Browser>;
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
  private browserPromise: Promise<Browser> | undefined;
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
      const pending: PendingJob = {
        start: (): void => {
          void this.execute(job).then(resolve, reject);
        },
        reject,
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

  private async execute<T>(job: BrowserRenderJob<T>): Promise<T> {
    let context: BrowserContext | undefined;
    try {
      return await this.withTimeout(async () => {
        const browser = await this.getBrowser();
        context = await browser.createBrowserContext(this.contextOptions);
        return job(context);
      });
    } catch (error) {
      throw normalizeNodeRenderError(
        error,
        NodeRenderErrorCode.RenderFailed,
        "Browser rendering failed",
      );
    } finally {
      try {
        await context?.close();
      } finally {
        this.finishJob();
      }
    }
  }

  private async withTimeout<T>(job: () => Promise<T>): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        reject(
          new NodeRenderError(
            NodeRenderErrorCode.Timeout,
            `Render timed out after ${String(this.timeoutMs)}ms`,
          ),
        );
      }, this.timeoutMs);
    });
    try {
      return await Promise.race([Promise.resolve().then(job), timedOut]);
    } finally {
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }
    }
  }

  private getBrowser(): Promise<Browser> {
    if (this.browserPromise === undefined) {
      this.browserPromise = this.launcher.launch(this.launchOptions).catch((error: unknown) => {
        this.browserPromise = undefined;
        throw normalizeNodeRenderError(
          error,
          NodeRenderErrorCode.BrowserFailed,
          "Chromium launch failed",
        );
      });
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
    let browser: Browser;
    try {
      browser = await browserPromise;
    } catch {
      return;
    }
    await browser.close();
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
  launch(options: LaunchOptions): Promise<Browser> {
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
