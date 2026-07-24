import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  createConverter,
  type BytesImage,
  type ImageRenderer,
  type MarkdownParser,
  type OperationControl,
  type ParserOptions,
  type RenderRequest,
  type SlackUploader,
} from "slackmark";

import { createNodeConverter, ManagedNodeConverter } from "../src/create-node-converter.js";
import { NodeRenderError, NodeRenderErrorCode } from "../src/errors.js";
import type { PuppeteerRenderJob, RenderRuntime } from "../src/puppeteer-render-runtime.js";
import { UploadScheduler } from "../src/upload-scheduler.js";

const CONTROL: OperationControl = { signal: undefined, deadlineMs: undefined };

describe("createNodeConverter", () => {
  it("converts plain Markdown without eager browser startup", async () => {
    const converter = createNodeConverter();
    try {
      const result = await converter.convert("# Hello **Slack**", { control: CONTROL });
      expect(result.blocks.length).toBeGreaterThan(0);
      expect(result.text).toContain("Hello Slack");
    } finally {
      await converter.close(CONTROL);
    }
  });

  it("rejects conversion after close with typed shutdown", async () => {
    const converter = createNodeConverter();
    await converter.close(CONTROL);

    await expect(converter.convert("$$\nx^2\n$$", { control: CONTROL })).rejects.toMatchObject({
      name: "OperationShutdownError",
      code: "operation_shutdown",
      stage: "conversion_admission",
    });
    await expect(
      converter.convertToMessages("# closed", { control: CONTROL }),
    ).rejects.toMatchObject({
      code: "operation_shutdown",
    });
  });

  it("closes idempotently before the browser starts", async () => {
    const converter = createNodeConverter();
    const first = converter.close(CONTROL);
    const second = converter.close(CONTROL);

    expect(second).toBe(first);
    await expect(first).resolves.toBeUndefined();
  });

  it("wraps invalid renderer limits as typed configuration errors", () => {
    const error = captureThrownError(() =>
      createNodeConverter({
        rendering: { concurrency: 0 },
      }),
    );

    expect(error).toBeInstanceOf(ConfigurationError);
    expect(error).toMatchObject({
      name: "ConfigurationError",
      message: "Invalid slackmark-node configuration: concurrency must be a positive integer",
      cause: expect.any(RangeError),
    });
  });

  it("fails closed on unknown factory and conversion options", async () => {
    const factoryError = captureThrownError(() =>
      createNodeConverter({
        // @ts-expect-error The happy-path factory does not accept uploaders.
        uploader: new RecordingUploader("F_DEFAULT"),
      }),
    );
    expect(factoryError).toMatchObject({
      name: "ConfigurationError",
      code: "invalid_option",
      message: "Unknown options option: uploader",
    });

    const converter = createNodeConverter();
    try {
      await expect(
        converter.convert("# unsafe override", {
          control: CONTROL,
          // @ts-expect-error Custom renderer composition uses slackmark.createConverter().
          renderers: [],
        }),
      ).rejects.toMatchObject({
        name: "ConfigurationError",
        message:
          "NodeConverter owns renderers; configure custom renderers with slackmark.createConverter()",
      });
      await expect(
        // @ts-expect-error OperationControl is mandatory.
        converter.convert("# missing control", {}),
      ).rejects.toMatchObject({
        code: "invalid_operation_control",
      });
    } finally {
      await converter.close(CONTROL);
    }
  });

  it("rejects primitive, array, nested, and enum option mistakes", () => {
    const operations: ReadonlyArray<{
      readonly run: () => unknown;
      readonly message: string;
    }> = [
      {
        // @ts-expect-error Runtime validation for JavaScript.
        run: () => createNodeConverter({ rendering: 42 }),
        message: "rendering must be a plain object",
      },
      {
        // @ts-expect-error Runtime validation for JavaScript.
        run: () => createNodeConverter({ rendering: { mermaid: [] } }),
        message: "rendering.mermaid must be a plain object",
      },
      {
        // @ts-expect-error Runtime validation for JavaScript.
        run: () => createNodeConverter({ conversionDefaults: [] }),
        message: "conversionDefaults must be a plain object",
      },
      {
        // @ts-expect-error Runtime validation for JavaScript.
        run: () => createNodeConverter({ rendering: { mermaid: { theme: "bogus" } } }),
        message:
          "Invalid slackmark-node configuration: theme must be base, dark, default, forest, or neutral",
      },
      {
        // @ts-expect-error Runtime validation for JavaScript.
        run: () => createNodeConverter({ rendering: { math: { fontSize: 20 } } }),
        message: "Unknown rendering.math option: fontSize",
      },
    ];

    for (const operation of operations) {
      const error = captureThrownError(operation.run);
      expect(error).toMatchObject({ message: operation.message });
    }
  });

  it("aborts active conversion on close and rejects future admission", async () => {
    const parser = new BlockingParser();
    const runtime = new RecordingRuntime();
    const converter = managedConverter(createConverter({ parser }), runtime);
    const conversion = converter.convert("in flight", { control: CONTROL });
    await parser.started;

    const firstClose = converter.close(CONTROL);
    const secondClose = converter.close(CONTROL);

    expect(secondClose).toBe(firstClose);
    await expect(conversion).rejects.toMatchObject({
      name: "OperationShutdownError",
      code: "operation_shutdown",
    });
    await expect(firstClose).resolves.toBeUndefined();
    expect(runtime.closeCalls).toBe(1);
    await expect(converter.convert("# too late", { control: CONTROL })).rejects.toMatchObject({
      code: "operation_shutdown",
    });
    parser.release();
  });

  it("uses only the uploader provided for that conversion", async () => {
    const runtime = new RecordingRuntime();
    const uploader = new RecordingUploader("F_CALL");
    const converter = managedConverter(
      createConverter({
        enableMath: true,
        renderers: [new ByteRenderer()],
      }),
      runtime,
    );

    const result = await converter.convert("$$\nx^2\n$$", {
      control: CONTROL,
      uploader,
    });

    expect(uploader.uploads).toHaveLength(1);
    expect(JSON.stringify(result.blocks)).toContain("F_CALL");
    await converter.close(CONTROL);
  });

  it("enforces one absolute deadline across the whole conversion", async () => {
    const parser = new BlockingParser();
    const converter = managedConverter(createConverter({ parser }), new RecordingRuntime());
    const deadlineControl: OperationControl = {
      signal: undefined,
      deadlineMs: Date.now() + 5,
    };

    await expect(
      converter.convert("never parsed", { control: deadlineControl }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
      stage: "conversion",
    });
    parser.release();
    await converter.close(CONTROL);
  });

  it("distinguishes caller abort from deadline and shutdown", async () => {
    const controller = new AbortController();
    controller.abort("private reason");
    const converter = createNodeConverter();

    await expect(
      converter.convert("# aborted", {
        control: { signal: controller.signal, deadlineMs: undefined },
      }),
    ).rejects.toMatchObject({
      name: "OperationAbortedError",
      code: "operation_aborted",
    });
    await converter.close(CONTROL);
  });

  it("surfaces close cleanup failures", async () => {
    const runtime = new RecordingRuntime(
      new NodeRenderError(NodeRenderErrorCode.CleanupFailed, "cleanup failed", {
        stage: "browser_cleanup",
        retryable: true,
      }),
    );
    const converter = managedConverter(createConverter(), runtime);

    await expect(converter.close(CONTROL)).rejects.toMatchObject({
      code: NodeRenderErrorCode.CleanupFailed,
      stage: "browser_cleanup",
    });
  });
});

function managedConverter(
  converter: ReturnType<typeof createConverter>,
  runtime: RenderRuntime,
): ManagedNodeConverter {
  return new ManagedNodeConverter({
    converter,
    runtime,
    uploadScheduler: new UploadScheduler({ concurrency: 1, maxQueueSize: 1 }),
    warmupOperation: (control) => runtime.warmup(control),
  });
}

class RecordingRuntime implements RenderRuntime {
  readonly closeError: Error | undefined;
  closeCalls: number;

  constructor(closeError?: Error) {
    this.closeError = closeError;
    this.closeCalls = 0;
  }

  run<T>(_job: PuppeteerRenderJob<T>, _control: OperationControl): Promise<T> {
    return Promise.reject(new Error("Unexpected render"));
  }

  warmup(_control: OperationControl): Promise<void> {
    return Promise.resolve();
  }

  close(_control: OperationControl): Promise<void> {
    this.closeCalls += 1;
    return this.closeError === undefined ? Promise.resolve() : Promise.reject(this.closeError);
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

class ByteRenderer implements ImageRenderer {
  readonly id: string;

  constructor() {
    this.id = "test-bytes";
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "math";
  }

  render(
    request: RenderRequest,
    _control: OperationControl,
  ): Promise<({ readonly altText: string } & BytesImage) | null> {
    return Promise.resolve({
      kind: "bytes",
      data: new Uint8Array([137, 80, 78, 71]),
      mimeType: "image/png",
      filename: "math.png",
      altText: request.altText,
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

  upload(image: BytesImage, _control: OperationControl): Promise<{ readonly fileId: string }> {
    this.uploads.push(image);
    return Promise.resolve({ fileId: this.fileId });
  }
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

function captureThrownError(operation: () => unknown): unknown {
  try {
    operation();
  } catch (error) {
    return error;
  }
  throw new Error("Expected operation to throw");
}
