import type { Browser, LaunchOptions } from "puppeteer";
import { describe, expect, it } from "vitest";

import { NodeRenderErrorCode } from "../src/errors.js";
import { PuppeteerRenderRuntime, type BrowserLauncher } from "../src/puppeteer-render-runtime.js";

describe("PuppeteerRenderRuntime", () => {
  it("bounds pending work and includes queue wait in the timeout", async () => {
    const launcher = new SlowFailingLauncher(50);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
      timeoutMs: 10,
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
    const runtime = new PuppeteerRenderRuntime({
      launcher: new RejectingLauncher(),
    });

    await expect(runtime.run(async () => "unused")).rejects.toEqual(
      expect.objectContaining({
        code: NodeRenderErrorCode.BrowserFailed,
        message: "Chromium launch failed",
      }),
    );
    await runtime.close();
  });

  it("rejects queued jobs and future admission when closing", async () => {
    const launcher = new SlowFailingLauncher(30);
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      concurrency: 1,
      maxQueueSize: 1,
      timeoutMs: 10,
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
});

class RejectingLauncher implements BrowserLauncher {
  launch(_options: LaunchOptions): Promise<Browser> {
    return Promise.reject(new Error("sensitive /local/browser/path"));
  }
}

class SlowFailingLauncher implements BrowserLauncher {
  readonly delayMs: number;
  calls: number;

  constructor(delayMs: number) {
    this.delayMs = delayMs;
    this.calls = 0;
  }

  launch(_options: LaunchOptions): Promise<Browser> {
    this.calls += 1;
    return new Promise<Browser>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error("late launch failure"));
      }, this.delayMs);
    });
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
