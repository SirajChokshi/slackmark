import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  createConverter,
  type MarkdownParser,
  type OperationContext,
  type ParserOptions,
  type BytesImage,
  type ImageRenderer,
  type RenderRequest,
  type SlackUploader,
} from "slackmark";

import { createNodeConverter, ManagedNodeConverter } from "../src/create-node-converter.js";
import { NodeRenderErrorCode } from "../src/errors.js";
import type { PuppeteerRenderJob, RenderRuntime } from "../src/puppeteer-render-runtime.js";
import { UploadScheduler } from "../src/upload-scheduler.js";

describe("createNodeConverter", () => {
  it("converts plain Markdown without eager browser startup", async () => {
    const converter = createNodeConverter();
    try {
      const result = await converter.convert("# Hello **Slack**");
      expect(result.blocks.length).toBeGreaterThan(0);
      expect(result.text).toContain("Hello Slack");
    } finally {
      await converter.close();
    }
  });

  it("rejects conversion after close as lifecycle misuse", async () => {
    const converter = createNodeConverter();
    await converter.close();

    await expect(converter.convert("$$\nx^2\n$$")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
      message: "Node converter is closed",
    });
    await expect(converter.convertToMessages("# closed")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
    });
  });

  it("closes idempotently before the browser starts", async () => {
    const converter = createNodeConverter();
    const first = converter.close();
    const second = converter.close();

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

  it("fails closed on unknown JavaScript options", () => {
    const error = captureThrownError(() =>
      createNodeConverter({
        // @ts-expect-error Runtime validation for misspelled/untyped options.
        rendering: { networkPolicy: "allow" },
      }),
    );

    expect(error).toMatchObject({
      name: "ConfigurationError",
      code: "invalid_option",
      message: "Unknown rendering option: networkPolicy",
    });
  });

  it("rejects JavaScript attempts to replace owned per-call collaborators", async () => {
    const converter = createNodeConverter();

    try {
      await expect(
        // @ts-expect-error Runtime guard for untyped JavaScript callers.
        converter.convert("# unsafe override", { renderers: [] }),
      ).rejects.toMatchObject({
        name: "ConfigurationError",
        message:
          "NodeConverter owns renderers; configure custom renderers with slackmark.createConverter()",
      });
    } finally {
      await converter.close();
    }
  });

  it("drains an in-flight conversion before closing its runtime", async () => {
    const parser = new BlockingParser();
    const runtime = new RecordingRuntime();
    const converter = new ManagedNodeConverter({
      converter: createConverter({ parser }),
      runtime,
      defaultUploader: undefined,
      uploadScheduler: new UploadScheduler({ concurrency: 1, maxQueueSize: 1 }),
      warmupOperation: (context) => runtime.warmup(context),
    });
    const conversion = converter.convert("in flight");
    await parser.started;

    let closeSettled = false;
    const firstClose = converter.close();
    const secondClose = converter.close();
    void firstClose.then(() => {
      closeSettled = true;
      return undefined;
    });
    await Promise.resolve();

    expect(secondClose).toBe(firstClose);
    expect(closeSettled).toBe(false);
    expect(runtime.closeCalls).toBe(0);
    await expect(converter.convert("# too late")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
    });

    parser.release();
    await expect(conversion).resolves.toMatchObject({ text: "in flight" });
    await expect(firstClose).resolves.toBeUndefined();
    expect(closeSettled).toBe(true);
    expect(runtime.closeCalls).toBe(1);
  });

  it("uses a per-call uploader before the factory default", async () => {
    const runtime = new RecordingRuntime();
    const defaultUploader = new RecordingUploader("F_DEFAULT");
    const perCallUploader = new RecordingUploader("F_CALL");
    const converter = new ManagedNodeConverter({
      converter: createConverter({
        enableMath: true,
        renderers: [new ByteRenderer()],
      }),
      runtime,
      defaultUploader,
      uploadScheduler: new UploadScheduler({ concurrency: 1, maxQueueSize: 1 }),
      warmupOperation: (context) => runtime.warmup(context),
    });

    const first = await converter.convert("$$\nx^2\n$$");
    const second = await converter.convert("$$\ny^2\n$$", {
      uploader: perCallUploader,
    });

    expect(defaultUploader.uploads).toHaveLength(1);
    expect(perCallUploader.uploads).toHaveLength(1);
    expect(JSON.stringify(first.blocks)).toContain("F_DEFAULT");
    expect(JSON.stringify(second.blocks)).toContain("F_CALL");
    await converter.close();
  });
});

class RecordingRuntime implements RenderRuntime {
  closeCalls: number;

  constructor() {
    this.closeCalls = 0;
  }

  run<T>(_job: PuppeteerRenderJob<T>, _context?: OperationContext): Promise<T> {
    return Promise.reject(new Error("Unexpected render"));
  }

  warmup(_context?: OperationContext): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closeCalls += 1;
    return Promise.resolve();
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
  readonly output: "bytes";

  constructor() {
    this.id = "test-bytes";
    this.output = "bytes";
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "math";
  }

  render(request: RenderRequest): Promise<({ readonly altText: string } & BytesImage) | null> {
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

  upload(image: BytesImage): Promise<{ readonly fileId: string }> {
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
