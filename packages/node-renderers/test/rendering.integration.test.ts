import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  createConverter,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
  validateBlocks,
} from "slackmark";

import { createNodeConverter, NodeRenderError, NodeRenderErrorCode } from "../src/index.js";
import { KatexRenderer, MermaidRenderer } from "../src/renderers.js";
import {
  LocalKatexAssetLoader,
  LocalMermaidAssetLoader,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
  type BrowserHandle,
  type BrowserLauncher,
  type KatexAssetLoader,
} from "../src/puppeteer.js";
import type { LaunchOptions, Page } from "puppeteer";

const CI_LAUNCH_OPTIONS = {
  // GitHub-hosted Ubuntu disables the user namespaces Chrome's sandbox needs.
  // Production defaults remain sandboxed; this exception is test-runner only.
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
};
const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

it("warms the high-level converter without Slack credentials", async () => {
  const converter = createNodeConverter({
    rendering: { launchOptions: CI_LAUNCH_OPTIONS },
    uploader: new RecordingUploader(),
  });
  try {
    await expect(converter.warmup({ timeoutMs: 30_000 })).resolves.toBeUndefined();
    const result = await converter.convert("$$\nx^2\n$$", { timeoutMs: 30_000 });
    expect(result.blocks[0]?.type).toBe("image");
    expect(result.receipts).toHaveLength(1);
  } finally {
    await converter.close();
  }
}, 60_000);

it("renders and uploads real Mermaid and KaTeX PNGs with denied browser egress", async () => {
  const runtime = new PuppeteerRenderRuntime({
    launcher: new PuppeteerBrowserLauncher(),
    launchOptions: CI_LAUNCH_OPTIONS,
    concurrency: 2,
    maxQueueSize: 4,
  });
  const server = createServer((_request, response) => {
    serverRequests += 1;
    response.end("unexpected");
  });
  let serverRequests = 0;

  try {
    await listen(server);
    const address = server.address() as AddressInfo;
    const navigation = await runtime.run(async (context) => {
      const page = await context.newPage();
      try {
        await page.goto(`http://127.0.0.1:${String(address.port)}/private`, {
          timeout: 2_000,
          waitUntil: "domcontentloaded",
        });
        return "loaded";
      } catch {
        return "blocked";
      }
    }, deadlineControl(30_000));
    expect(navigation).toBe("blocked");
    expect(serverRequests).toBe(0);

    const uploader = new RecordingUploader();
    const converter = createConverter({
      enableMath: true,
      renderers: [
        new MermaidRenderer({
          runtime,
          assets: new LocalMermaidAssetLoader(),
        }),
        new KatexRenderer({
          runtime,
          assets: new LocalKatexAssetLoader(),
        }),
      ],
      uploader,
    });
    const result = await converter.convert(
      `# Rendered locally

\`\`\`mermaid
flowchart LR
  Agent --> Slack
\`\`\`

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$`,
      { timeoutMs: 30_000 },
    );

    validateBlocks(result.blocks);
    expect(result.degradations).toEqual([]);
    expect(uploader.uploads).toHaveLength(2);
    expect(uploader.uploads[0]?.filename).toMatch(/^mermaid-[a-f0-9]{16}\.png$/u);
    expect(uploader.uploads[1]?.filename).toMatch(/^math-[a-f0-9]{16}\.png$/u);
    for (const upload of uploader.uploads) {
      expect(Array.from(upload.data.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(upload.data.byteLength).toBeGreaterThan(1_000);
    }
    expect(
      result.blocks.filter((block) => block.type === "image").map((block) => block.slack_file),
    ).toEqual([{ id: "FRENDER1" }, { id: "FRENDER2" }]);
    expect(result.receipts).toHaveLength(2);

    const artifactDirectory =
      process.env["SLACKMARK_ARTIFACT_DIR"] ??
      fileURLToPath(new URL("../test-results/node-renderers/", import.meta.url));
    await mkdir(artifactDirectory, { recursive: true });
    for (const upload of uploader.uploads) {
      await writeFile(`${artifactDirectory}/${upload.filename}`, upload.data);
    }
    await writeFile(
      `${artifactDirectory}/slack-payload.json`,
      `${JSON.stringify({ blocks: result.blocks, text: result.text }, undefined, 2)}\n`,
    );
  } finally {
    await closeServer(server);
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("classifies real Mermaid and KaTeX dimension failures as layout", async () => {
  const cases = [
    {
      createRenderer: (runtime: PuppeteerRenderRuntime) =>
        new MermaidRenderer({
          runtime,
          assets: new LocalMermaidAssetLoader(),
          maxWidth: 1,
        }),
      request: {
        lang: "mermaid",
        source: "flowchart LR\nA --> B",
        altText: "diagram",
      },
    },
    {
      createRenderer: (runtime: PuppeteerRenderRuntime) =>
        new KatexRenderer({
          runtime,
          assets: new LocalKatexAssetLoader(),
          maxWidth: 1,
        }),
      request: {
        lang: "math",
        source: "x^2",
        altText: "math",
      },
    },
  ];

  for (const testCase of cases) {
    const runtime = integrationRuntime();
    try {
      await expect(
        testCase.createRenderer(runtime).render(testCase.request, deadlineControl(30_000)),
      ).rejects.toMatchObject({
        code: NodeRenderErrorCode.DimensionLimit,
        stage: "layout",
        retryable: false,
      });
    } finally {
      await runtime.close(CONTEXT);
    }
  }
}, 60_000);

it("locks Mermaid security limits and blocks diagram-selected resources", async () => {
  let serverRequests = 0;
  const server = createServer((_request, response) => {
    serverRequests += 1;
    response.writeHead(302, { location: "http://127.0.0.1:1/redirected" });
    response.end();
  });
  const runtime = integrationRuntime();
  const renderer = new MermaidRenderer({
    runtime,
    assets: new LocalMermaidAssetLoader(),
    maxEdges: 2,
  });

  try {
    await listen(server);
    const address = server.address() as AddressInfo;
    const selectedUrls = [
      `http://127.0.0.1:${String(address.port)}/asset.png`,
      "https://mermaid-cli-intercept.invalid/etc/passwd.css",
      "file:///etc/passwd",
      "data:image/png;base64,AAAA",
      "blob:https://example.com/id",
    ];
    for (const selectedUrl of selectedUrls) {
      await renderer
        .render(
          {
            lang: "mermaid",
            source: `flowchart LR\nA@{ img: "${selectedUrl}", label: "blocked" }`,
            altText: "blocked resource",
          },
          deadlineControl(30_000),
        )
        .catch(() => undefined);
    }
    expect(serverRequests).toBe(0);

    await expect(
      renderer.render(
        {
          lang: "mermaid",
          source:
            '%%{init: {"maxEdges": 9999, "securityLevel": "loose", "suppressErrorRendering": false}}%%\nflowchart LR\nA-->B\nB-->C\nC-->D',
          altText: "too many edges",
        },
        deadlineControl(30_000),
      ),
    ).rejects.toMatchObject({ code: NodeRenderErrorCode.RenderFailed });
  } finally {
    await closeServer(server);
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("does not forward hostile Mermaid source to process output", async () => {
  const runtime = integrationRuntime();
  const renderer = new MermaidRenderer({
    runtime,
    assets: new LocalMermaidAssetLoader(),
  });
  const captured: string[] = [];
  const stdoutWrite = process.stdout.write.bind(process.stdout);
  const stderrWrite = process.stderr.write.bind(process.stderr);
  const capture = (chunk: unknown): boolean => {
    captured.push(String(chunk));
    return true;
  };

  Object.defineProperty(process.stdout, "write", { configurable: true, value: capture });
  Object.defineProperty(process.stderr, "write", { configurable: true, value: capture });
  try {
    await renderer
      .render(
        {
          lang: "mermaid",
          source: "TOP_SECRET_CONSOLE_OUTPUT !!! invalid mermaid",
          altText: "invalid",
        },
        deadlineControl(30_000),
      )
      .catch(() => undefined);
  } finally {
    Object.defineProperty(process.stdout, "write", {
      configurable: true,
      value: stdoutWrite,
    });
    Object.defineProperty(process.stderr, "write", {
      configurable: true,
      value: stderrWrite,
    });
    await runtime.close(CONTEXT);
  }
  expect(captured.join("")).not.toContain("TOP_SECRET_CONSOLE_OUTPUT");
}, 60_000);

it("does not start a render callback after browser startup times out", async () => {
  const runtime = new PuppeteerRenderRuntime({
    launcher: new PuppeteerBrowserLauncher(),
    launchOptions: CI_LAUNCH_OPTIONS,
  });
  let callbackRan = false;

  try {
    await expect(
      runtime.run(async () => {
        callbackRan = true;
      }, deadlineControl(1)),
    ).rejects.toMatchObject({ code: "operation_deadline_exceeded" });
  } finally {
    await runtime.close(CONTEXT);
  }
  expect(callbackRan).toBe(false);
}, 60_000);

it("bounds KaTeX parsing inside the runtime without exposing source", async () => {
  const runtime = integrationRuntime();
  const secretSource = "\\notacommand{TOP_SECRET_SOURCE}";
  const renderer = new KatexRenderer({
    runtime,
    assets: new LocalKatexAssetLoader(),
  });

  try {
    const error = await captureError(
      renderer.render(
        {
          lang: "math",
          source: secretSource,
          altText: "invalid math",
        },
        deadlineControl(30_000),
      ),
    );
    expect(error).toMatchObject({
      code: NodeRenderErrorCode.RenderFailed,
      message: "KaTeX rendering failed",
    });
    expect(String(error)).not.toContain(secretSource);
  } finally {
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("surfaces missing KaTeX assets as runtime renderer errors", async () => {
  const runtime = integrationRuntime();
  const assetError = new NodeRenderError(
    NodeRenderErrorCode.AssetMissing,
    "Unable to load local KaTeX assets",
    {
      stage: "asset_load",
      retryable: false,
      cause: new Error("font file missing"),
    },
  );
  const renderer = new KatexRenderer({
    runtime,
    assets: new FailingKatexAssets(assetError),
  });

  try {
    const error = await captureError(
      renderer.render(
        {
          lang: "math",
          source: "x^2",
          altText: "math",
        },
        deadlineControl(30_000),
      ),
    );
    expect(error).toBeInstanceOf(NodeRenderError);
    expect(error).toMatchObject({
      message: "Unable to load local KaTeX assets",
    });
    expect(error).toBe(assetError);
  } finally {
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("shuts down active and queued work and closes its context", async () => {
  const runtime = integrationRuntime({ concurrency: 1 });
  const activeStarted = deferred();
  const releaseActive = deferred();
  let activePage: Page | undefined;

  const active = runtime.run(async (context) => {
    activePage = await context.newPage();
    activeStarted.resolve();
    await releaseActive.promise;
    return "active complete";
  }, CONTEXT);
  await activeStarted.promise;
  const queued = runtime.run(async () => "queued", CONTEXT);
  const closing = runtime.close(deadlineControl(5_000));

  await expect(queued).rejects.toMatchObject({ code: "operation_shutdown" });
  await expect(active).rejects.toMatchObject({ code: "operation_shutdown" });
  expect(runtime.status().active).toBe(1);
  releaseActive.resolve();
  await expect(closing).resolves.toBeUndefined();
  expect(activePage?.isClosed()).toBe(true);
  await expect(runtime.run(async () => "late", CONTEXT)).rejects.toMatchObject({
    code: "operation_shutdown",
  });
}, 60_000);

it("never exceeds configured render concurrency", async () => {
  const runtime = integrationRuntime({ concurrency: 2 });
  let active = 0;
  let maxActive = 0;

  try {
    await Promise.all(
      Array.from({ length: 6 }, () =>
        runtime.run(async () => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await wait(25);
          active -= 1;
        }, deadlineControl(30_000)),
      ),
    );
  } finally {
    await runtime.close(CONTEXT);
  }
  expect(maxActive).toBe(2);
}, 60_000);

it("closes a timed-out render page and recovers the slot", async () => {
  const runtime = integrationRuntime({ concurrency: 1 });
  let timedOutPage: Page | undefined;

  try {
    await runtime.run(async () => "warm", deadlineControl(30_000));
    await expect(
      runtime.run(async (context) => {
        timedOutPage = await context.newPage();
        await timedOutPage.waitForFunction(() => false, { timeout: 0 });
      }, deadlineControl(1_000)),
    ).rejects.toMatchObject({ code: "operation_deadline_exceeded" });

    await waitUntil(() => timedOutPage?.isClosed() === true);
    await expect(runtime.run(async () => "recovered", deadlineControl(30_000))).resolves.toBe(
      "recovered",
    );
  } finally {
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("retains a timed-out custom job slot until its underlying promise settles", async () => {
  const runtime = integrationRuntime({
    concurrency: 1,
  });
  const release = deferred();

  await expect(
    runtime.run(async () => release.promise, deadlineControl(500)),
  ).rejects.toMatchObject({
    code: "operation_deadline_exceeded",
  });
  expect(runtime.status()).toMatchObject({ active: 1, queued: 0 });
  const queued = runtime.run(async () => "queued", deadlineControl(30_000));
  const queuedShutdown = captureError(queued);
  await expect(runtime.close(deadlineControl(50), "cancel")).rejects.toMatchObject({
    code: "operation_deadline_exceeded",
  });
  expect(await queuedShutdown).toMatchObject({ code: "operation_shutdown" });
  expect(runtime.status().active).toBe(1);
  release.resolve();
  await waitUntil(() => runtime.status().active === 0);
}, 60_000);

it("force-closes each current browser when repeated context cleanup hangs", async () => {
  const launcher = new CountingBrowserLauncher();
  const runtime = new PuppeteerRenderRuntime({
    launcher,
    launchOptions: CI_LAUNCH_OPTIONS,
  });

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    await expect(
      runtime.run(async (context) => {
        Object.defineProperty(context, "close", {
          value: (): Promise<void> => new Promise<void>(() => {}),
        });
      }, deadlineControl(30_000)),
    ).rejects.toMatchObject({
      code: NodeRenderErrorCode.CleanupFailed,
      stage: "context_cleanup",
    });
    expect(launcher.handles).toHaveLength(attempt);
    expect(launcher.handles[attempt - 1]?.forceCloseCalls).toBe(1);
  }
  await expect(runtime.close(CONTEXT)).resolves.toBeUndefined();
}, 60_000);

it("invalidates and relaunches after immediate context cleanup rejection", async () => {
  const launcher = new CountingBrowserLauncher();
  const runtime = new PuppeteerRenderRuntime({
    launcher,
    launchOptions: CI_LAUNCH_OPTIONS,
  });

  await expect(
    runtime.run(async (context) => {
      Object.defineProperty(context, "close", {
        value: (): Promise<void> => Promise.reject(new Error("context close rejected")),
      });
    }, deadlineControl(30_000)),
  ).rejects.toMatchObject({
    code: NodeRenderErrorCode.CleanupFailed,
    stage: "context_cleanup",
  });
  expect(launcher.handles[0]?.forceCloseCalls).toBe(1);
  await expect(runtime.run(async () => "recovered", deadlineControl(30_000))).resolves.toBe(
    "recovered",
  );
  expect(launcher.launches).toBe(2);
  await runtime.close(CONTEXT);
}, 60_000);

it("contains synchronous context close throws from cancellation and relaunches", async () => {
  const launcher = new CountingBrowserLauncher();
  const runtime = new PuppeteerRenderRuntime({
    launcher,
    launchOptions: CI_LAUNCH_OPTIONS,
  });
  const callbackStarted = deferred();
  const controller = new AbortController();

  const operation = runtime.run(
    async (context) => {
      const page = await context.newPage();
      Object.defineProperty(context, "close", {
        value: (): never => {
          throw new Error("synchronous context close");
        },
      });
      callbackStarted.resolve();
      await page.waitForFunction(() => false, { timeout: 0 });
    },
    {
      signal: controller.signal,
      deadlineMs: Date.now() + 30_000,
    },
  );
  const operationError = captureError(operation);
  await callbackStarted.promise;
  controller.abort();
  await expect(operationError).resolves.toMatchObject({
    code: "operation_aborted",
  });
  await waitUntil(() => runtime.status().active === 0);
  expect(launcher.handles[0]?.forceCloseCalls).toBe(1);
  await expect(runtime.run(async () => "recovered", deadlineControl(30_000))).resolves.toBe(
    "recovered",
  );
  expect(launcher.launches).toBe(2);
  await runtime.close(CONTEXT);
}, 60_000);

it("preserves primary render failure while forcing rejected context cleanup", async () => {
  const launcher = new CountingBrowserLauncher();
  const runtime = new PuppeteerRenderRuntime({
    launcher,
    launchOptions: CI_LAUNCH_OPTIONS,
  });

  await expect(
    runtime.run(async (context) => {
      Object.defineProperty(context, "close", {
        value: (): Promise<void> => Promise.reject(new Error("context close rejected")),
      });
      throw new Error("primary render failure");
    }, deadlineControl(30_000)),
  ).rejects.toMatchObject({
    code: NodeRenderErrorCode.RenderFailed,
    stage: "render",
  });
  expect(launcher.handles[0]?.forceCloseCalls).toBe(1);
  await runtime.close(CONTEXT);
}, 60_000);

it("closes the page and recovers after render work throws", async () => {
  const runtime = integrationRuntime();
  let failedPage: Page | undefined;

  try {
    await expect(
      runtime.run(async (context) => {
        failedPage = await context.newPage();
        throw new Error("synthetic screenshot failure");
      }, deadlineControl(30_000)),
    ).rejects.toMatchObject({ code: NodeRenderErrorCode.RenderFailed });
    expect(failedPage?.isClosed()).toBe(true);
    await expect(runtime.run(async () => "recovered", deadlineControl(30_000))).resolves.toBe(
      "recovered",
    );
  } finally {
    await runtime.close(CONTEXT);
  }
}, 60_000);

it("relaunches Chromium after the shared browser disconnects", async () => {
  const launcher = new CountingBrowserLauncher();
  const runtime = new PuppeteerRenderRuntime({
    launcher,
    launchOptions: CI_LAUNCH_OPTIONS,
  });

  try {
    await runtime
      .run(async (context) => {
        await context.browser().close();
      }, deadlineControl(30_000))
      .catch(() => undefined);
    await expect(runtime.run(async () => "recovered", deadlineControl(30_000))).resolves.toBe(
      "recovered",
    );
    expect(launcher.launches).toBe(2);
  } finally {
    await runtime.close(CONTEXT);
  }
}, 60_000);

class RecordingUploader implements SlackUploader {
  readonly uploads: BytesImage[];

  constructor() {
    this.uploads = [];
  }

  upload(
    image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.uploads.push(image);
    const fileId = `FRENDER${String(this.uploads.length)}`;
    return Promise.resolve({
      fileId,
      receipt: {
        kind: "upload",
        provider: "test",
        phase: UploadPhase.Completed,
        fileId,
        shared: false,
        processing: UploadProcessing.NotRequested,
        retrySafety: RetrySafety.Never,
      },
    });
  }
}

class FailingKatexAssets implements KatexAssetLoader {
  readonly error: NodeRenderError;

  constructor(error: NodeRenderError) {
    this.error = error;
  }

  loadCss(): Promise<string> {
    return Promise.reject(this.error);
  }

  loadScript(): Promise<string> {
    return Promise.reject(this.error);
  }
}

class CountingBrowserLauncher implements BrowserLauncher {
  readonly handles: CountingBrowserHandle[];
  private readonly launcher: PuppeteerBrowserLauncher;
  launches: number;

  constructor() {
    this.handles = [];
    this.launcher = new PuppeteerBrowserLauncher();
    this.launches = 0;
  }

  async launch(options: LaunchOptions, context: OperationContext): Promise<BrowserHandle> {
    this.launches += 1;
    const browser = await this.launcher.launch(options, context);
    const handle = new CountingBrowserHandle(browser);
    this.handles.push(handle);
    return handle;
  }
}

class CountingBrowserHandle implements BrowserHandle {
  private readonly browser: BrowserHandle;
  forceCloseCalls: number;

  constructor(browser: BrowserHandle) {
    this.browser = browser;
    this.forceCloseCalls = 0;
  }

  get connected(): boolean {
    return this.browser.connected;
  }

  createBrowserContext(
    options?: Parameters<BrowserHandle["createBrowserContext"]>[0],
  ): ReturnType<BrowserHandle["createBrowserContext"]> {
    return this.browser.createBrowserContext(options);
  }

  close(): Promise<void> {
    return this.browser.close();
  }

  forceClose(): Promise<void> {
    this.forceCloseCalls += 1;
    return this.browser.forceClose();
  }

  on(event: "disconnected", handler: () => void): void {
    this.browser.on(event, handler);
  }
}

function integrationRuntime(
  options: {
    readonly concurrency?: number;
  } = {},
): PuppeteerRenderRuntime {
  return new PuppeteerRenderRuntime({
    launcher: new PuppeteerBrowserLauncher(),
    launchOptions: CI_LAUNCH_OPTIONS,
    concurrency: options.concurrency,
  });
}

function deadlineControl(milliseconds: number): OperationContext {
  return { signal: undefined, deadlineMs: Date.now() + milliseconds };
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

function wait(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function waitUntil(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (condition()) {
      return;
    }
    await wait(10);
  }
  throw new Error("Timed out waiting for condition");
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}

function listen(server: ReturnType<typeof createServer>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

function closeServer(server: ReturnType<typeof createServer>): Promise<void> {
  if (!server.listening) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) {
        resolve();
      } else {
        reject(error);
      }
    });
  });
}
