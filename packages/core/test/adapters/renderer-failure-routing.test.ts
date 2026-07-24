import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  OperationAbortedError,
  convert,
  createConverter,
  type BytesImage,
  type ImageRenderer,
  type OperationContext,
  type RenderRequest,
  type SlackUploader,
  type UploadReceipt,
  UploadPhase,
  UploadProcessing,
  RetrySafety,
} from "../../src/index.js";
import { SlackUploadError, SlackUploadStage } from "../../src/slack.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import { FakeUploader } from "../fakes/fake-uploader.js";

const VALID_IMAGE_URL = "https://cdn.example.test/rendered.png";

describe("renderer failure truthfulness", () => {
  it("discards buffered failures when a later renderer succeeds", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          id: "failing",
          lang: "dot",
          error: new Error("private failure"),
        }),
        new FakeImageRenderer({
          id: "succeeding",
          lang: "dot",
          result: urlResult(VALID_IMAGE_URL),
        }),
      ],
    });

    expect(requireImage(result).image_url).toBe(VALID_IMAGE_URL);
    expect(result.degradations).toEqual([]);
    expect(result.receipts).toEqual([]);
  });

  it("defaults alt text to the request and permits an explicit override", async () => {
    const fallback = await convert("```dot\ndigraph {}\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          result: { kind: "url", imageUrl: VALID_IMAGE_URL },
        }),
      ],
    });
    const overridden = await convert("```dot\ndigraph {}\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          result: { kind: "url", imageUrl: VALID_IMAGE_URL, altText: "custom" },
        }),
      ],
    });

    expect(requireImage(fallback).alt_text).toBe("dot diagram");
    expect(requireImage(overridden).alt_text).toBe("custom");
  });

  it("requires HTTPS without credentials and enforces Slack URL length", async () => {
    const invalidUrls = [
      "http://example.test/image.png",
      "https://user:secret@example.test/image.png",
      "data:image/png;base64,AAAA",
      "../image.png",
      `https://example.test/${"x".repeat(3_000)}`,
    ];
    const result = await convert("```dot\ndigraph {}\n```", {
      renderers: invalidUrls.map(
        (imageUrl, index) =>
          new FakeImageRenderer({
            id: `invalid-${String(index)}`,
            lang: "dot",
            result: urlResult(imageUrl),
          }),
      ),
    });

    expect(hasPreformattedBlock(result)).toBe(true);
    expect(
      result.degradations.filter((item) => item.details?.code === "invalid_renderer_url"),
    ).toHaveLength(invalidUrls.length);
  });

  it("enforces each renderer's declared output at runtime", async () => {
    const result = await convert("```dot\ndigraph {}\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          output: "url",
          result: bytesResult(),
        }),
      ],
      uploader: new FakeUploader(),
    });

    expect(hasPreformattedBlock(result)).toBe(true);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({ code: "renderer_output_mismatch" }),
      }),
    );
  });

  it("continues after bytes without an uploader when a URL renderer recovers", async () => {
    const result = await convert("```dot\ndigraph {}\n```", {
      renderers: [
        new FakeImageRenderer({
          id: "bytes",
          lang: "dot",
          output: "bytes",
          result: bytesResult(),
        }),
        new FakeImageRenderer({ id: "decline", lang: "dot", output: "url", result: null }),
        new FakeImageRenderer({
          id: "recover",
          lang: "dot",
          result: urlResult(VALID_IMAGE_URL),
        }),
      ],
    });

    expect(requireImage(result).image_url).toBe(VALID_IMAGE_URL);
    expect(result.degradations).toEqual([]);
  });

  it("throws terminal configuration only after an unhandled bytes result", async () => {
    const error = await captureError(
      convert("```dot\ndigraph {}\n```", {
        renderers: [
          new FakeImageRenderer({
            id: "bytes",
            lang: "dot",
            output: "bytes",
            result: bytesResult(),
          }),
          new FakeImageRenderer({
            id: "decline",
            lang: "dot",
            output: "url",
            result: null,
          }),
        ],
      }),
    );

    expect(error).toMatchObject({
      name: "ConfigurationError",
      code: "bytes_uploader_missing",
      stage: "upload",
      receipts: [],
    });
  });

  it.each([
    {
      name: "empty bytes",
      image: { ...bytesResult(), data: new Uint8Array() },
    },
    {
      name: "MIME mismatch",
      image: { ...bytesResult(), mimeType: "image/jpeg" as const },
    },
    {
      name: "unsafe filename",
      image: { ...bytesResult(), filename: "../image.png" },
    },
    {
      name: "oversized bytes",
      image: {
        ...bytesResult(),
        data: new Uint8Array(10 * 1024 * 1024 + 1),
      },
    },
  ])("rejects $name before upload", async ({ image }) => {
    const uploader = new FakeUploader();
    const result = await convert("```dot\ndigraph {}\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: image })],
      uploader,
    });

    expect(hasPreformattedBlock(result)).toBe(true);
    expect(uploader.uploads).toEqual([]);
    expect(result.degradations[0]?.details?.code).toBe("invalid_renderer_output");
  });

  it("handles throwing renderer descriptor and result getters safely", async () => {
    await expect(
      createConverter({ renderers: [new ThrowingDescriptorRenderer()] }).convert("```dot\nx\n```"),
    ).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "invalid_renderer",
    });

    const result = await convert("```dot\nx\n```", {
      renderers: [new ThrowingResultRenderer()],
    });
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(result.degradations[0]?.details?.code).toBe("invalid_renderer_output");
  });

  it("rejects duplicate effective renderer IDs", async () => {
    await expect(
      convert("```dot\nx\n```", {
        renderers: [
          new FakeImageRenderer({ id: "duplicate", lang: "dot" }),
          new FakeImageRenderer({ id: "duplicate", lang: "dot" }),
        ],
      }),
    ).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "duplicate_renderer_id",
    });
  });

  it("preserves upload receipts when a later renderer succeeds", async () => {
    const uploader = new ReceiptFailingUploader();
    const result = await convert("```dot\nx\n```", {
      renderers: [
        new FakeImageRenderer({ id: "bytes", lang: "dot", result: bytesResult() }),
        new FakeImageRenderer({ id: "url", lang: "dot", result: urlResult(VALID_IMAGE_URL) }),
      ],
      uploader,
    });

    expect(requireImage(result).image_url).toBe(VALID_IMAGE_URL);
    expect(result.degradations).toEqual([]);
    expect(result.receipts).toEqual([
      expect.objectContaining({
        rendererId: "bytes",
        phase: UploadPhase.Allocated,
        fileId: "FRECEIPT1",
        retrySafety: RetrySafety.MayDuplicate,
      }),
    ]);
    expect(Object.isFrozen(result.receipts)).toBe(true);
    expect(Object.isFrozen(result.receipts[0])).toBe(true);
  });

  it("preserves receipts on source fallback and terminal configuration errors", async () => {
    const uploader = new ReceiptFailingUploader();
    const fallback = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ id: "bytes", lang: "dot", result: bytesResult() })],
      uploader,
    });
    expect(hasPreformattedBlock(fallback)).toBe(true);
    expect(fallback.receipts).toHaveLength(1);

    const error = await captureError(
      convert("```dot\nx\n```", {
        renderers: [
          new FakeImageRenderer({ id: "bytes", lang: "dot", result: bytesResult() }),
          new FakeImageRenderer({
            id: "config",
            lang: "dot",
            error: new ConfigurationError("bad renderer"),
          }),
        ],
        uploader,
      }),
    );
    expect(error).toMatchObject({ receipts: [expect.objectContaining({ fileId: "FRECEIPT1" })] });
  });

  it("attaches known receipts to typed cancellation", async () => {
    const receipt = uploadReceipt();
    const uploader: SlackUploader = {
      upload: () =>
        Promise.reject(
          new OperationAbortedError("upload", {
            receipts: [receipt],
          }),
        ),
    };
    const error = await captureError(
      convert("```dot\nx\n```", {
        renderers: [new FakeImageRenderer({ id: "bytes", lang: "dot", result: bytesResult() })],
        uploader,
      }),
    );

    expect(error).toMatchObject({
      name: "OperationAbortedError",
      receipts: [expect.objectContaining({ fileId: "FRECEIPT1" })],
    });
  });

  it("normalizes uploaded file IDs and rejects unsafe values", async () => {
    const normalized = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
      uploader: new FakeUploader("  FABC123  "),
    });
    expect(requireImage(normalized).slack_file).toEqual({ id: "FABC123" });

    const invalid = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
      uploader: new FakeUploader("bad/id"),
    });
    expect(hasPreformattedBlock(invalid)).toBe(true);
    expect(invalid.degradations[0]?.details?.code).toBe("invalid_upload_result");
    expect(invalid.receipts).toHaveLength(1);
  });

  it("rejects promptly on relative timeout while renderer stop remains cooperative", async () => {
    const renderer = new SlowRenderer();
    const startedAt = Date.now();
    const error = await captureError(
      convert("```dot\nx\n```", {
        renderers: [renderer],
        timeoutMs: 5,
      }),
    );

    expect(Date.now() - startedAt).toBeLessThan(40);
    expect(error).toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
    });
    await renderer.settled;
  });

  it("rejects malformed uploader descriptors and throwing result getters", async () => {
    await expect(
      convert("```dot\nx\n```", {
        renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
        uploader: new ThrowingUploaderDescriptor(),
      }),
    ).rejects.toMatchObject({ code: "invalid_uploader" });

    const result = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
      uploader: new ThrowingUploadResultUploader(),
    });
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(result.degradations[0]?.details?.code).toBe("invalid_upload_result");
    expect(result.receipts[0]?.phase).toBe(UploadPhase.Unknown);
  });
});

class ThrowingDescriptorRenderer implements ImageRenderer<"url"> {
  readonly id: string;

  constructor() {
    this.id = "throwing-descriptor";
  }

  get output(): "url" {
    throw new Error("descriptor getter failed");
  }

  canRender(_request: RenderRequest): boolean {
    return true;
  }

  render(_request: RenderRequest, _context: OperationContext): Promise<never> {
    return Promise.reject(new Error("unreachable"));
  }
}

class ThrowingResultRenderer implements ImageRenderer<"url"> {
  readonly id: string;
  readonly output: "url";

  constructor() {
    this.id = "throwing-result";
    this.output = "url";
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "dot";
  }

  render(_request: RenderRequest, _context: OperationContext): Promise<ThrowingUrlResult> {
    return Promise.resolve(new ThrowingUrlResult());
  }
}

class ThrowingUrlResult {
  readonly imageUrl: string;

  constructor() {
    this.imageUrl = VALID_IMAGE_URL;
  }

  get kind(): "url" {
    throw new Error("result getter failed");
  }
}

class ReceiptFailingUploader implements SlackUploader {
  upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    return Promise.reject(
      new SlackUploadError("private failure", {
        stage: SlackUploadStage.UploadBytes,
        code: "http_503",
        status: 503,
        receipt: uploadReceipt(),
      }),
    );
  }
}

class SlowRenderer implements ImageRenderer<"url"> {
  readonly id: string;
  readonly output: "url";
  readonly settled: Promise<void>;
  private readonly settle: () => void;

  constructor() {
    let settlePromise: (() => void) | undefined;
    this.id = "slow";
    this.output = "url";
    this.settled = new Promise<void>((resolve) => {
      settlePromise = resolve;
    });
    this.settle = (): void => {
      settlePromise?.();
    };
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "dot";
  }

  async render(
    _request: RenderRequest,
    _context: OperationContext,
  ): Promise<{ readonly kind: "url"; readonly imageUrl: string }> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 50);
    });
    this.settle();
    return urlResult(VALID_IMAGE_URL);
  }
}

class ThrowingUploaderDescriptor implements SlackUploader {
  get upload(): SlackUploader["upload"] {
    throw new Error("uploader getter failed");
  }
}

class ThrowingUploadResultUploader implements SlackUploader {
  upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    return Promise.resolve(new ThrowingUploadResult());
  }
}

class ThrowingUploadResult {
  readonly fileId: string;

  constructor() {
    this.fileId = "FRESULT1";
  }

  get receipt(): UploadReceipt {
    throw new Error("receipt getter failed");
  }
}

function uploadReceipt(): UploadReceipt {
  return {
    kind: "upload",
    provider: "slack",
    phase: UploadPhase.Allocated,
    fileId: "FRECEIPT1",
    shared: false,
    processing: UploadProcessing.NotRequested,
    status: 503,
    retryAfterMs: 1_000,
    providerCode: "http_503",
    retrySafety: RetrySafety.MayDuplicate,
  };
}

function urlResult(imageUrl: string): {
  readonly kind: "url";
  readonly imageUrl: string;
} {
  return { kind: "url", imageUrl };
}

function bytesResult(): BytesImage {
  return {
    kind: "bytes",
    data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    mimeType: "image/png",
    filename: "rendered.png",
  };
}

function requireImage(
  result: Awaited<ReturnType<typeof convert>>,
): Extract<(typeof result.blocks)[number], { readonly type: "image" }> {
  const image = result.blocks.find((block) => block.type === "image");
  expect(image?.type).toBe("image");
  if (image?.type !== "image") {
    throw new Error("Expected image block");
  }
  validateBlocks(result.blocks);
  return image;
}

function hasPreformattedBlock(result: Awaited<ReturnType<typeof convert>>): boolean {
  return result.blocks.some(
    (block) =>
      block.type === "rich_text" &&
      block.elements.some((element) => element.type === "rich_text_preformatted"),
  );
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
