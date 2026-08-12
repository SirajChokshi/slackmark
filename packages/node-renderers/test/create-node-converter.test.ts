import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  OperationAbortedError,
  OperationError,
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  createConverter,
  type BytesImage,
  type BytesImageRenderer,
  type MarkdownParser,
  type OperationContext,
  type ParserOptions,
  type RenderRequest,
  type SlackUploader,
  type UploadReceipt,
  type UrlImageRenderer,
} from "slackmark";
import { SlackUploadError, SlackUploadStage } from "slackmark/slack";

import { createNodeConverter, ManagedNodeConverter } from "../src/create-node-converter.js";
import { NodeRenderError, NodeRenderErrorCode } from "../src/errors.js";
import { createOperationScope } from "../src/operation-control.js";
import type {
  CloseBehavior,
  PuppeteerRenderJob,
  RenderRuntime,
  WorkQueueStatus,
} from "../src/puppeteer-render-runtime.js";
import { UploadScheduler } from "../src/upload-scheduler.js";

describe("createNodeConverter", () => {
  it("creates operation-local errors from a shared external abort reason", () => {
    const controller = new AbortController();
    const shared = new OperationAbortedError("external");
    const first = createOperationScope({ signal: controller.signal }, "first");
    const second = createOperationScope({ signal: controller.signal }, "second");
    controller.abort(shared);

    const firstReason = first.context.signal?.reason as OperationError;
    const secondReason = second.context.signal?.reason as OperationError;
    expect(firstReason).not.toBe(secondReason);
    expect(firstReason).not.toBe(shared);
    expect(secondReason).not.toBe(shared);
    expect(firstReason.cause).toBe(shared);
    expect(secondReason.cause).toBe(shared);
    first.cleanup();
    second.cleanup();
  });

  it("keeps dollar amounts literal even though it forces enableMath on", async () => {
    const converter = createNodeConverter();
    const result = await converter.convert("Compare $200/mo versus $350/mo.");
    expect(result.text).toContain("$200/mo versus $350/mo");
    expect(result.degradations.some((d) => d.nodeType === "inlineMath")).toBe(false);
    await converter.close();
  });

  it("restores single-dollar math when the factory opts into it", async () => {
    const converter = createNodeConverter({ enableInlineMath: true });
    const result = await converter.convert("Area: $x^2$.");
    expect(result.degradations.some((d) => d.nodeType === "inlineMath")).toBe(true);
    await converter.close();
  });

  it("keeps first use ergonomic and browser startup lazy", async () => {
    const converter = createNodeConverter();
    const result = await converter.convert("# Hello **Slack**");

    expect(result.text).toContain("Hello Slack");
    expect(result.receipts).toEqual([]);
    expect(converter.status()).toMatchObject({
      state: "open",
      activeOperations: 0,
    });
    await converter.close();
    expect(converter.status().state).toBe("closed");
  });

  it("appends additional renderers in order while preserving built-ins", async () => {
    const calls: string[] = [];
    const converter = createNodeConverter({
      additionalRenderers: [
        new RecordingUrlRenderer("first", calls, null),
        new RecordingUrlRenderer("second", calls, "https://images.example.test/dot.png"),
      ],
    });

    const custom = await converter.convert("```dot\ndigraph {}\n```");
    expect(calls).toEqual(["first", "second"]);
    expect(custom.blocks).toContainEqual(
      expect.objectContaining({
        type: "image",
        image_url: "https://images.example.test/dot.png",
      }),
    );

    calls.length = 0;
    const native = await converter.convert('```mermaid\npie\n"A" : 1\n```');
    expect(native.blocks[0]?.type).toBe("data_visualization");
    expect(calls).toEqual([]);
    await converter.close();
  });

  it("rejects collisions with built-ins and between additional renderers", () => {
    expect(() =>
      createNodeConverter({
        additionalRenderers: [
          new RecordingUrlRenderer("mermaid", [], "https://images.example.test/a.png"),
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "duplicate_renderer_id" }));

    expect(() =>
      createNodeConverter({
        additionalRenderers: [
          new RecordingUrlRenderer("same", [], null),
          new RecordingUrlRenderer("same", [], null),
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "duplicate_renderer_id" }));
  });

  it("uses direct factory defaults, upload group, and per-call uploader precedence", async () => {
    const factoryUploader = new RecordingUploader("FDEFAULT1");
    const callUploader = new RecordingUploader("FCALL123");
    const converter = createNodeConverter({
      capabilities: "latest",
      upload: { concurrency: 1, maxQueueSize: 2 },
      uploader: factoryUploader,
      additionalRenderers: [new ByteRenderer("dot")],
    });

    const first = await converter.convert("```dot\nx\n```");
    const second = await converter.convert("```dot\ny\n```", {
      uploader: callUploader,
    });

    expect(JSON.stringify(first.blocks)).toContain("FDEFAULT1");
    expect(JSON.stringify(second.blocks)).toContain("FCALL123");
    expect(factoryUploader.uploads).toHaveLength(1);
    expect(callUploader.uploads).toHaveLength(1);
    expect(first.receipts).toHaveLength(1);
    await converter.close();
  });

  it("reports queue admission as safely retryable without invoking uploader", async () => {
    const uploader = new BlockingUploader();
    const runtime = new RecordingRuntime();
    const converter = new ManagedNodeConverter({
      converter: createConverter({
        renderers: [new ByteRenderer("dot")],
      }),
      runtime,
      defaultUploader: uploader,
      uploadScheduler: new UploadScheduler({
        concurrency: 1,
        maxQueueSize: 0,
      }),
      warmupOperation: (operation) => runtime.warmup(operation),
    });
    const first = converter.convert("```dot\nfirst\n```");
    await uploader.started;

    const rejected = await converter.convert("```dot\nsecond\n```");
    expect(rejected.degradations).toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({
          code: "upload_queue_full",
          stage: "admission",
          retryable: true,
        }),
      }),
    );
    expect(rejected.receipts).toEqual([
      expect.objectContaining({
        phase: UploadPhase.Requested,
        retrySafety: RetrySafety.Safe,
      }),
    ]);
    expect(uploader.calls).toBe(1);

    uploader.release();
    await expect(first).resolves.toBeDefined();
    await converter.close();
  });

  it("rejects legacy nesting and misplaced upload scheduling options", () => {
    expect(() =>
      createNodeConverter({
        // @ts-expect-error Unreleased legacy surface is rejected at runtime.
        conversionDefaults: { capabilities: "latest" },
      }),
    ).toThrow(/Unknown options option: conversionDefaults/u);
    expect(() =>
      createNodeConverter({
        // @ts-expect-error Upload scheduling belongs under upload.
        rendering: { uploadConcurrency: 2 },
      }),
    ).toThrow(/Unknown rendering option: uploadConcurrency/u);
  });

  it("rejects malformed prototypes and collaborator getters", () => {
    expect(() =>
      createNodeConverter(
        // @ts-expect-error Runtime defense for JavaScript callers.
        new Date(),
      ),
    ).toThrow(/plain object/u);
    expect(() =>
      createNodeConverter({
        uploader: new ThrowingUploaderDescriptor(),
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_uploader" }));
  });

  it.each([
    { rendering: { concurrency: 0 } },
    { rendering: { maxQueueSize: -1 } },
    { rendering: { mermaid: { backgroundColor: 42 } } },
    { rendering: { mermaid: { theme: "unknown" } } },
    { rendering: { mermaid: { runtime: {} } } },
    { rendering: { mermaid: { assets: {} } } },
    { rendering: { math: { backgroundColor: 42 } } },
    { rendering: { math: { fontSizePx: 0 } } },
    { rendering: { math: { runtime: {} } } },
    { rendering: { math: { assets: {} } } },
    { upload: { concurrency: 0 } },
    { upload: { maxQueueSize: -1 } },
    { capabilities: { tableBlock: "yes" } },
    { enableMath: "yes" },
    { enableInlineMath: "yes" },
  ])("rejects malformed owned Node values", (options) => {
    expect(() => createNodeConverter(options as never)).toThrow(
      expect.objectContaining({ name: "ConfigurationError" }),
    );
  });

  it("rethrows render ConfigurationError and wraps upload RangeError", () => {
    expect(() => createNodeConverter({ rendering: { maxQueueSize: -1 } })).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_node_configuration",
        message: "maxQueueSize must be a non-negative integer",
      }),
    );
    expect(() => createNodeConverter({ upload: { maxQueueSize: -1 } })).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_node_configuration",
        message:
          "Invalid slackmark-node configuration: upload.maxQueueSize must be a non-negative integer",
        cause: expect.any(RangeError),
      }),
    );
  });

  it("rejects invalid async call options instead of throwing synchronously", async () => {
    const converter = createNodeConverter();
    const close = converter.close({ behavior: "invalid" as never });
    await expect(close).rejects.toBeInstanceOf(ConfigurationError);
    await expect(converter.warmup({ timeoutMs: 0 })).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.convert("# getter", {
        get timeoutMs(): never {
          throw new Error("timeout getter");
        },
      }),
    ).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.convert("# getter", {
        get capabilities(): never {
          throw new Error("capabilities getter");
        },
      }),
    ).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.convert("# getter", {
        get mentionResolvers(): never {
          throw new Error("mention getter");
        },
      }),
    ).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.close({
        get behavior(): never {
          throw new Error("behavior getter");
        },
      }),
    ).rejects.toBeInstanceOf(ConfigurationError);
    await converter.close();
  });

  it("rejects caller timeout promptly but retains accounting until parsing settles", async () => {
    const parser = new BlockingParser();
    const runtime = new RecordingRuntime();
    const converter = managedConverter(createConverter({ parser }), runtime);
    const conversion = converter.convert("blocked", { timeoutMs: 5 });
    await parser.started;

    await expect(conversion).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
    });
    expect(converter.status().activeOperations).toBe(1);
    parser.release();
    await waitUntil(() => converter.status().activeOperations === 0);
    await converter.close();
  });

  it("exposes exact eventual receipts for late uploader fulfillment and rejection", async () => {
    const fulfilled = new DeferredUploader();
    const fulfilledConverter = managedByteConverter(fulfilled);
    const fulfilledAbort = new AbortController();
    const fulfilledPromise = fulfilledConverter.convert("```dot\nx\n```", {
      signal: fulfilledAbort.signal,
    });
    await fulfilled.started;
    fulfilledAbort.abort();
    const fulfilledError = await captureError(fulfilledPromise);
    expect(fulfilledError).toBeInstanceOf(OperationError);
    const fulfilledOperation = fulfilledError as OperationError;
    expect(fulfilledOperation.receipts).toEqual([]);
    fulfilled.resolve({
      fileId: "FLATE1",
      receipt: uploadReceipt("FLATE1"),
    });
    await expect(fulfilledOperation.settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FLATE1", phase: UploadPhase.Completed }),
    ]);
    expect(fulfilledOperation.receipts).toEqual([]);
    await waitUntil(() => fulfilledConverter.status().activeOperations === 0);
    await fulfilledConverter.close();

    const rejected = new DeferredUploader();
    const rejectedConverter = managedByteConverter(rejected);
    const rejectedAbort = new AbortController();
    const rejectedPromise = rejectedConverter.convert("```dot\nx\n```", {
      signal: rejectedAbort.signal,
    });
    await rejected.started;
    rejectedAbort.abort();
    const rejectedError = (await captureError(rejectedPromise)) as OperationError;
    rejected.reject(
      new SlackUploadError("late failure", {
        stage: SlackUploadStage.UploadBytes,
        code: "http_503",
        status: 503,
        receipt: {
          ...uploadReceipt("FLATE2"),
          phase: UploadPhase.Allocated,
          retrySafety: RetrySafety.MayDuplicate,
        },
      }),
    );
    await expect(rejectedError.settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FLATE2", phase: UploadPhase.Allocated }),
    ]);
    await waitUntil(() => rejectedConverter.status().activeOperations === 0);
    await rejectedConverter.close();
  });

  it("scopes shutdown settledReceipts to operations active at first close", async () => {
    const uploader = new DeferredUploader();
    const converter = managedByteConverter(uploader);
    const conversion = converter.convert("```dot\nx\n```");
    const conversionError = captureError(conversion);
    await uploader.started;

    const closeError = (await captureError(
      converter.close({ behavior: "cancel", timeoutMs: 10 }),
    )) as {
      readonly receipts: ReadonlyArray<UploadReceipt>;
      readonly settledReceipts: Promise<ReadonlyArray<UploadReceipt>>;
    };
    expect(await conversionError).toMatchObject({ code: "operation_shutdown" });
    expect(closeError.receipts).toEqual([]);

    uploader.resolve({
      fileId: "FCLOSE1",
      receipt: uploadReceipt("FCLOSE1"),
    });
    await expect(closeError.settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FCLOSE1" }),
    ]);
    await waitUntil(() => converter.status().activeOperations === 0);
  });

  it("drains by default, rejects new work, and reports status", async () => {
    const parser = new BlockingParser();
    const runtime = new RecordingRuntime();
    const converter = managedConverter(createConverter({ parser }), runtime);
    const conversion = converter.convert("drain");
    await parser.started;
    const close = converter.close({ timeoutMs: 1_000 });

    expect(converter.status()).toMatchObject({
      state: "closing",
      activeOperations: 1,
    });
    await expect(converter.convert("late")).rejects.toMatchObject({
      code: "operation_shutdown",
    });
    parser.release();
    await expect(conversion).resolves.toMatchObject({ text: "drain" });
    await expect(close).resolves.toBeUndefined();
    expect(converter.status().state).toBe("closed");
    expect(runtime.closeBehaviors).toEqual(["drain"]);
  });

  it("cancel requests cooperative stop but shutdown timeout reports retained work", async () => {
    const parser = new BlockingParser();
    const converter = managedConverter(createConverter({ parser }), new RecordingRuntime());
    const conversion = converter.convert("cancel");
    const cancelled = captureError(conversion);
    await parser.started;

    const firstClose = converter.close({ behavior: "cancel", timeoutMs: 10 });
    const secondClose = converter.close({ behavior: "drain", timeoutMs: 1_000 });
    expect(secondClose).toBe(firstClose);
    const closeError = await captureError(firstClose);
    expect(await cancelled).toMatchObject({ code: "operation_shutdown" });
    expect(closeError).toMatchObject({
      name: "NodeShutdownTimeoutError",
      code: "shutdown_timeout",
      status: expect.objectContaining({ activeOperations: 1 }),
    });
    expect(converter.status().state).toBe("close-failed");

    parser.release();
    await waitUntil(() => converter.status().activeOperations === 0);
    expect(converter.status().state).toBe("close-failed");
  });

  it("does not retain completed-operation receipts in converter lifetime state", async () => {
    const runtime = new RecordingRuntime(
      new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "cleanup failed", {
        stage: "browser_cleanup",
        retryable: true,
      }),
    );
    const uploader = new RecordingUploader("FRECEIPT1");
    const converter = managedConverter(
      createConverter({
        renderers: [new ByteRenderer("dot")],
      }),
      runtime,
      uploader,
    );
    await converter.convert("```dot\nx\n```");

    const error = await captureError(converter.close());
    expect(error).toMatchObject({
      code: NodeRenderErrorCode.CleanupFailed,
      receipts: [],
    });
  });
});

function managedConverter(
  converter: ReturnType<typeof createConverter>,
  runtime: RenderRuntime,
  defaultUploader?: SlackUploader,
): ManagedNodeConverter {
  return new ManagedNodeConverter({
    converter,
    runtime,
    defaultUploader,
    uploadScheduler: new UploadScheduler({ concurrency: 1, maxQueueSize: 1 }),
    warmupOperation: (operation) => runtime.warmup(operation),
  });
}

function managedByteConverter(uploader: SlackUploader): ManagedNodeConverter {
  return new ManagedNodeConverter({
    converter: createConverter({
      renderers: [new ByteRenderer("dot")],
    }),
    runtime: new RecordingRuntime(),
    defaultUploader: uploader,
    uploadScheduler: new UploadScheduler({ concurrency: 1, maxQueueSize: 1 }),
    warmupOperation: () => Promise.resolve(),
  });
}

class RecordingRuntime implements RenderRuntime {
  readonly closeError: Error | undefined;
  readonly closeBehaviors: CloseBehavior[];

  constructor(closeError?: Error) {
    this.closeError = closeError;
    this.closeBehaviors = [];
  }

  run<T>(_job: PuppeteerRenderJob<T>, _operation: OperationContext): Promise<T> {
    return Promise.reject(new Error("Unexpected render"));
  }

  warmup(_operation: OperationContext): Promise<void> {
    return Promise.resolve();
  }

  close(_operation: OperationContext, behavior: CloseBehavior = "cancel"): Promise<void> {
    this.closeBehaviors.push(behavior);
    return this.closeError === undefined ? Promise.resolve() : Promise.reject(this.closeError);
  }

  status(): WorkQueueStatus {
    return { accepting: true, active: 0, queued: 0, retainedBytes: 0 };
  }
}

class BlockingParser implements MarkdownParser {
  readonly started: Promise<void>;
  private readonly releasePromise: Promise<void>;
  private readonly signalStarted: () => void;
  private readonly signalReleased: () => void;

  constructor() {
    const started = deferred();
    const released = deferred();
    this.started = started.promise;
    this.releasePromise = released.promise;
    this.signalStarted = started.resolve;
    this.signalReleased = released.resolve;
  }

  async parse(
    markdown: string,
    _options: ParserOptions,
  ): Promise<Awaited<ReturnType<MarkdownParser["parse"]>>> {
    this.signalStarted();
    await this.releasePromise;
    return {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [{ type: "text", value: markdown }],
        },
      ],
    };
  }

  release(): void {
    this.signalReleased();
  }
}

class RecordingUrlRenderer implements UrlImageRenderer {
  readonly id: string;
  readonly output: "url";
  private readonly calls: string[];
  private readonly imageUrl: string | null;

  constructor(id: string, calls: string[], imageUrl: string | null) {
    this.id = id;
    this.output = "url";
    this.calls = calls;
    this.imageUrl = imageUrl;
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "dot";
  }

  render(
    _request: RenderRequest,
    _operation: OperationContext,
  ): Promise<{ readonly kind: "url"; readonly imageUrl: string } | null> {
    this.calls.push(this.id);
    return Promise.resolve(
      this.imageUrl === null ? null : { kind: "url", imageUrl: this.imageUrl },
    );
  }
}

class ByteRenderer implements BytesImageRenderer {
  readonly id: string;
  readonly output: "bytes";
  private readonly language: string;

  constructor(language: string) {
    this.id = `${language}-bytes`;
    this.output = "bytes";
    this.language = language;
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === this.language;
  }

  render(_request: RenderRequest, _operation: OperationContext): Promise<BytesImage> {
    return Promise.resolve({
      kind: "bytes",
      data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      mimeType: "image/png",
      filename: "rendered.png",
    });
  }
}

class RecordingUploader implements SlackUploader {
  readonly fileId: string;
  readonly uploads: BytesImage[];

  constructor(fileId: string) {
    this.fileId = fileId;
    this.uploads = [];
  }

  upload(
    image: BytesImage,
    _operation: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.uploads.push(image);
    return Promise.resolve({
      fileId: this.fileId,
      receipt: uploadReceipt(this.fileId),
    });
  }
}

class BlockingUploader implements SlackUploader {
  readonly started: Promise<void>;
  calls: number;
  private readonly released: Promise<void>;
  private readonly signalStarted: () => void;
  private readonly signalReleased: () => void;

  constructor() {
    const started = deferred();
    const released = deferred();
    this.started = started.promise;
    this.calls = 0;
    this.released = released.promise;
    this.signalStarted = started.resolve;
    this.signalReleased = released.resolve;
  }

  async upload(
    _image: BytesImage,
    _operation: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.calls += 1;
    this.signalStarted();
    await this.released;
    return {
      fileId: "FBLOCK1",
      receipt: uploadReceipt("FBLOCK1"),
    };
  }

  release(): void {
    this.signalReleased();
  }
}

class DeferredUploader implements SlackUploader {
  readonly started: Promise<void>;
  private readonly result: Promise<{
    readonly fileId: string;
    readonly receipt: UploadReceipt;
  }>;
  private readonly signalStarted: () => void;
  private readonly resolveResult: (value: {
    readonly fileId: string;
    readonly receipt: UploadReceipt;
  }) => void;
  private readonly rejectResult: (error: unknown) => void;

  constructor() {
    const started = deferred();
    let resolveUpload:
      | ((value: { readonly fileId: string; readonly receipt: UploadReceipt }) => void)
      | undefined;
    let rejectUpload: ((error: unknown) => void) | undefined;
    this.started = started.promise;
    this.result = new Promise((resolve, reject) => {
      resolveUpload = resolve;
      rejectUpload = reject;
    });
    this.signalStarted = started.resolve;
    this.resolveResult = (value): void => {
      resolveUpload?.(value);
    };
    this.rejectResult = (error): void => {
      rejectUpload?.(error);
    };
  }

  upload(): Promise<{
    readonly fileId: string;
    readonly receipt: UploadReceipt;
  }> {
    this.signalStarted();
    return this.result;
  }

  resolve(value: { readonly fileId: string; readonly receipt: UploadReceipt }): void {
    this.resolveResult(value);
  }

  reject(error: unknown): void {
    this.rejectResult(error);
  }
}

class ThrowingUploaderDescriptor implements SlackUploader {
  get upload(): SlackUploader["upload"] {
    throw new Error("getter failed");
  }
}

function uploadReceipt(fileId: string): UploadReceipt {
  return {
    kind: "upload",
    provider: "test",
    phase: UploadPhase.Completed,
    fileId,
    shared: false,
    processing: UploadProcessing.NotRequested,
    retrySafety: RetrySafety.Never,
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

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
