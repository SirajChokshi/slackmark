import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  OperationAbortedError,
  OperationError,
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
import { type FakeUploadResult, FakeUploader } from "../fakes/fake-uploader.js";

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
      "https:",
      "https://",
      "https:///path",
      "http:relative",
      "https://user:secret@example.test/image.png",
      "data:image/png;base64,AAAA",
      "../image.png",
      " https://example.test/image.png ",
      "https://example.test/image.png\n",
      "https://example.test/image.png?x=|bad",
      "https://example.test/image.png?x=<bad>",
      "https://example.test/image.png?x=>bad",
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
    expect(() => createConverter({ renderers: [new ThrowingDescriptorRenderer()] })).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_renderer",
      }),
    );

    const result = await convert("```dot\nx\n```", {
      renderers: [new ThrowingResultRenderer()],
    });
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(result.degradations[0]?.details?.code).toBe("invalid_renderer_output");
  });

  it("rejects duplicate effective renderer IDs at construction", () => {
    expect(() =>
      createConverter({
        renderers: [
          new FakeImageRenderer({ id: "duplicate", lang: "dot" }),
          new FakeImageRenderer({ id: "duplicate", lang: "dot" }),
        ],
      }),
    ).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "duplicate_renderer_id",
      }),
    );
  });

  it("preserves upload receipts when a later renderer succeeds", async () => {
    const uploader = receiptFailingUploader();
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

  it("preserves every receipt exposed by an ordinary uploader failure", async () => {
    const error = Object.assign(new Error("multi-attempt upload failed"), {
      receipts: [uploadReceipt("FATTEMPT1"), uploadReceipt("FATTEMPT2")],
    });
    const result = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ id: "bytes", lang: "dot", result: bytesResult() })],
      uploader: new FakeUploader({ error }),
    });

    expect(result.receipts.map((receipt) => receipt.fileId)).toEqual(["FATTEMPT1", "FATTEMPT2"]);
  });

  it("preserves receipts on source fallback and terminal configuration errors", async () => {
    const uploader = receiptFailingUploader();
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
    const uploader = new FakeUploader({
      error: new OperationAbortedError("upload", {
        receipts: [receipt],
      }),
    });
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

  it.each(["operation", "configuration"] as const)(
    "merges prompt and eventual receipts from a typed uploader %s error",
    async (kind) => {
      const settled = createDeferred<ReadonlyArray<UploadReceipt>>();
      const immediate = [uploadReceipt("FSETTLEA"), uploadReceipt("FSETTLEB")];
      const eventual = [
        uploadReceipt("FSETTLEA"),
        uploadReceipt("FSETTLEB"),
        uploadReceipt("FSETTLEC"),
        uploadReceipt("FSETTLEA"),
      ];
      const options = { receipts: immediate, settledReceipts: settled.promise };
      const sourceError =
        kind === "operation"
          ? new OperationAbortedError("upload", options)
          : new ConfigurationError("upload configuration failed", options);
      const thrown = await captureError(
        convert("```dot\nx\n```", {
          renderers: [bytesRenderer("settled-receipts")],
          uploader: new FakeUploader({ error: sourceError }),
        }),
      );
      if (!(thrown instanceof OperationError || thrown instanceof ConfigurationError)) {
        throw new Error("Expected typed conversion error");
      }

      expect(thrown).not.toBe(sourceError);
      expect(thrown.receipts.map((receipt) => receipt.fileId)).toEqual(["FSETTLEA", "FSETTLEB"]);
      expect(Object.isFrozen(thrown.receipts)).toBe(true);
      expect(thrown.receipts.every(Object.isFrozen)).toBe(true);

      let hasSettled = false;
      void thrown.settledReceipts.then(() => {
        hasSettled = true;
        return undefined;
      });
      await Promise.resolve();
      expect(hasSettled).toBe(false);

      settled.resolve(eventual);
      const finalReceipts = await thrown.settledReceipts;
      expect(finalReceipts.map((receipt) => receipt.fileId)).toEqual([
        "FSETTLEA",
        "FSETTLEB",
        "FSETTLEC",
        "FSETTLEA",
      ]);
      expect(Object.isFrozen(finalReceipts)).toBe(true);
      expect(finalReceipts.every(Object.isFrozen)).toBe(true);

      expect(sourceError.settledReceipts).toBe(settled.promise);
      expect(await sourceError.settledReceipts).toBe(eventual);
      expect(sourceError.receipts.map((receipt) => receipt.fileId)).toEqual([
        "FSETTLEA",
        "FSETTLEB",
      ]);
    },
  );

  it("counts a late receipt identical to prior and prompt conversion attempts", async () => {
    const settled = createDeferred<ReadonlyArray<UploadReceipt>>();
    const immediate = uploadReceipt("FIDENTICAL");
    const eventual = [uploadReceipt("FIDENTICAL"), uploadReceipt("FIDENTICAL")];
    const sourceError = new OperationAbortedError("upload", {
      receipts: [immediate],
      settledReceipts: settled.promise,
    });
    const uploader = new SequencedErrorUploader([
      new SlackUploadError("prior upload failed", {
        stage: SlackUploadStage.UploadBytes,
        receipt: uploadReceipt("FIDENTICAL"),
      }),
      sourceError,
    ]);
    const thrown = await captureError(
      convert("```dot\nx\n```", {
        renderers: [bytesRenderer("prior-identical"), bytesRenderer("current-identical")],
        uploader,
      }),
    );
    if (!(thrown instanceof OperationError)) {
      throw new Error("Expected operation error");
    }

    expect(thrown.receipts.map((receipt) => receipt.fileId)).toEqual(["FIDENTICAL", "FIDENTICAL"]);
    expect(thrown.receipts.map((receipt) => receipt.rendererId)).toEqual([
      "prior-identical",
      "current-identical",
    ]);
    expect(Object.isFrozen(thrown.receipts)).toBe(true);
    expect(thrown.receipts.every(Object.isFrozen)).toBe(true);

    let hasSettled = false;
    void thrown.settledReceipts.then(() => {
      hasSettled = true;
      return undefined;
    });
    await Promise.resolve();
    expect(hasSettled).toBe(false);

    settled.resolve(eventual);
    const finalReceipts = await thrown.settledReceipts;
    expect(finalReceipts.map((receipt) => receipt.fileId)).toEqual([
      "FIDENTICAL",
      "FIDENTICAL",
      "FIDENTICAL",
    ]);
    expect(finalReceipts.map((receipt) => receipt.rendererId)).toEqual([
      "prior-identical",
      "current-identical",
      undefined,
    ]);
    expect(Object.isFrozen(finalReceipts)).toBe(true);
    expect(finalReceipts.every(Object.isFrozen)).toBe(true);

    expect(sourceError.settledReceipts).toBe(settled.promise);
    expect(await sourceError.settledReceipts).toBe(eventual);
  });

  it("normalizes uploaded file IDs and rejects unsafe values", async () => {
    const normalized = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
      uploader: new FakeUploader({ fileId: "  FABC123  " }),
    });
    expect(requireImage(normalized).slack_file).toEqual({ id: "FABC123" });

    const invalid = await convert("```dot\nx\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", output: "bytes", result: bytesResult() })],
      uploader: new FakeUploader({ fileId: "bad/id" }),
    });
    expect(hasPreformattedBlock(invalid)).toBe(true);
    expect(invalid.degradations[0]?.details?.code).toBe("invalid_upload_result");
    expect(invalid.receipts).toHaveLength(1);
  });

  it("rejects promptly on relative timeout while renderer stop remains cooperative", async () => {
    const slow = slowRenderer();
    const startedAt = Date.now();
    const error = await captureError(
      convert("```dot\nx\n```", {
        renderers: [slow.renderer],
        timeoutMs: 5,
      }),
    );

    expect(Date.now() - startedAt).toBeLessThan(40);
    expect(error).toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
    });
    await slow.settled;
  });

  it("checks operation expiry immediately after a rejected renderer and keeps receipts", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const expiringRenderer = new FakeImageRenderer({
      id: "expiring",
      lang: "dot",
      error: new Error("renderer failed concurrently"),
      onRender: () => {
        deadlineMs = 0;
      },
    });
    const converter = createConverter({
      renderers: [bytesRenderer("receipt"), expiringRenderer],
      uploader: receiptFailingUploader(),
    });
    const error = await captureError(
      converter.convertWithContext("```dot\nx\n```", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    );

    expect(error).toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "render",
      receipts: [expect.objectContaining({ fileId: "FRECEIPT1" })],
    });
    await expect((error as OperationError).settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FRECEIPT1" }),
    ]);
  });

  it("gives operation expiry precedence over a concurrent renderer configuration error", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const converter = createConverter({
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          error: new ConfigurationError("renderer configuration failed"),
          onRender: () => {
            deadlineMs = 0;
          },
        }),
      ],
    });

    await expect(
      converter.convertWithContext("```dot\nx\n```", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "render",
    });
  });

  it("checks operation expiry immediately after a fulfilled renderer", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const converter = createConverter({
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult(VALID_IMAGE_URL),
          onRender: () => {
            deadlineMs = 0;
          },
        }),
      ],
    });

    await expect(
      converter.convertWithContext("```dot\nx\n```", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "render",
    });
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

  it("validates matching, omitted, mismatched, and throwing receipt file IDs", async () => {
    const matching = await convert("```dot\nx\n```", {
      renderers: [bytesRenderer("matching")],
      uploader: new FakeUploader({
        fileId: "FMATCH1",
        receipt: uploadReceipt("FMATCH1"),
      }),
    });
    expect(requireImage(matching).slack_file).toEqual({ id: "FMATCH1" });
    expect(matching.receipts[0]?.fileId).toBe("FMATCH1");

    const omitted = await convert("```dot\nx\n```", {
      renderers: [bytesRenderer("omitted")],
      uploader: new FakeUploader({
        fileId: "FOMITTED1",
        receipt: {
          ...uploadReceipt("FIGNORED1"),
          fileId: undefined,
        },
      }),
    });
    expect(requireImage(omitted).slack_file).toEqual({ id: "FOMITTED1" });
    expect(omitted.receipts[0]?.fileId).toBe("FOMITTED1");

    const mismatch = await convert("```dot\nx\n```", {
      renderers: [
        bytesRenderer("mismatch"),
        new FakeImageRenderer({
          id: "recovery-url",
          lang: "dot",
          output: "url",
          result: urlResult(VALID_IMAGE_URL),
        }),
      ],
      uploader: new FakeUploader({
        fileId: "FRETURN1",
        receipt: uploadReceipt("FRECEIPT1"),
      }),
    });
    expect(requireImage(mismatch).image_url).toBe(VALID_IMAGE_URL);
    expect(mismatch.degradations).toEqual([]);
    expect(mismatch.receipts).toEqual([
      expect.objectContaining({
        fileId: "FRECEIPT1",
        providerCode: "receipt_file_id_mismatch",
        retrySafety: RetrySafety.MayDuplicate,
      }),
    ]);

    const throwing = await convert("```dot\nx\n```", {
      renderers: [bytesRenderer("throwing")],
      uploader: new ThrowingUploadResultUploader(),
    });
    expect(hasPreformattedBlock(throwing)).toBe(true);
    expect(throwing.receipts[0]?.retrySafety).toBe(RetrySafety.MayDuplicate);
  });

  it("preserves identical no-ID receipt attempt multiplicity on terminal errors", async () => {
    for (const terminal of [
      new ConfigurationError("terminal configuration"),
      new OperationAbortedError("render"),
    ]) {
      const error = await captureError(
        convert("```dot\nx\n```", {
          renderers: [
            bytesRenderer("attempt-one"),
            bytesRenderer("attempt-two"),
            new FakeImageRenderer({
              id: "terminal",
              lang: "dot",
              output: "url",
              error: terminal,
            }),
          ],
          uploader: new FakeUploader({ error: new Error("unknown upload failure") }),
        }),
      );
      expect((error as { readonly receipts?: ReadonlyArray<UploadReceipt> }).receipts).toHaveLength(
        2,
      );
    }
  });

  it("requires exact boolean capability results and observes rejected thenables", async () => {
    const invalidValues: ReadonlyArray<unknown> = [
      "yes",
      {},
      Promise.resolve(true),
      Promise.reject(new Error("observed rejection")),
    ];
    const result = await convert("```dot\nx\n```", {
      renderers: invalidValues.map(
        (value, index) =>
          new FakeImageRenderer({
            id: `invalid-capability-${String(index)}`,
            lang: "dot",
            capabilityResult: value,
          }),
      ),
    });
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(
      result.degradations.filter(
        (item) => item.details?.code === "invalid_renderer_capability_result",
      ),
    ).toHaveLength(invalidValues.length);
  });

  it("supports both-output renderers returning URL or bytes", async () => {
    const url = await convert("```dot\nx\n```", {
      renderers: [
        new FakeImageRenderer({
          id: "both-url",
          lang: "dot",
          output: "both",
          result: urlResult(VALID_IMAGE_URL),
        }),
      ],
    });
    expect(requireImage(url).image_url).toBe(VALID_IMAGE_URL);

    const bytes = await convert("```dot\nx\n```", {
      renderers: [
        new FakeImageRenderer({
          id: "both-bytes",
          lang: "dot",
          output: "both",
          result: bytesResult(),
        }),
      ],
      uploader: new FakeUploader({ fileId: "FBOTH123" }),
    });
    expect(requireImage(bytes).slack_file).toEqual({ id: "FBOTH123" });
  });

  it("exposes prompt and eventual receipts for late uploader settlement", async () => {
    const fulfilled = deferredUploader();
    const fulfilledError = await promptTimeoutError(fulfilled.uploader);
    expect(fulfilledError.receipts).toEqual([]);
    expect(Object.isFrozen(fulfilledError.receipts)).toBe(true);
    fulfilled.resolve({
      fileId: "FLATE123",
      receipt: {
        ...uploadReceipt("FLATE123"),
        phase: UploadPhase.Completed,
        status: undefined,
        retryAfterMs: undefined,
        providerCode: undefined,
        retrySafety: RetrySafety.Never,
      },
    });
    await expect(fulfilledError.settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FLATE123", phase: UploadPhase.Completed }),
    ]);
    expect(fulfilledError.receipts).toEqual([]);

    const rejected = deferredUploader();
    const rejectedError = await promptTimeoutError(rejected.uploader);
    rejected.reject(
      new SlackUploadError("late rejection", {
        stage: SlackUploadStage.UploadBytes,
        code: "http_503",
        status: 503,
        receipt: uploadReceipt("FLATE456"),
      }),
    );
    await expect(rejectedError.settledReceipts).resolves.toEqual([
      expect.objectContaining({ fileId: "FLATE456", phase: UploadPhase.Allocated }),
    ]);
  });

  it("includes known receipts in prompt errors before a later collaborator settles", async () => {
    const blocker = blockingRenderer();
    const error = (await captureError(
      convert("```dot\nx\n```", {
        timeoutMs: 10,
        renderers: [bytesRenderer("known-attempt"), blocker.renderer],
        uploader: receiptFailingUploader(),
      }),
    )) as OperationError;
    expect(error.receipts).toHaveLength(1);
    let settled = false;
    void error.settledReceipts.then(() => {
      settled = true;
      return undefined;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    blocker.release();
    await expect(error.settledReceipts).resolves.toHaveLength(1);
  });

  it("isolates concurrent operations sharing one exported abort reason", async () => {
    const controller = new AbortController();
    const sharedReason = new OperationAbortedError("shared");
    const firstBlocker = blockingRenderer("first-blocker");
    const secondBlocker = blockingRenderer("second-blocker");
    const firstPromise = captureError(
      convert("```dot\nx\n```", {
        signal: controller.signal,
        renderers: [bytesRenderer("first-upload"), firstBlocker.renderer],
        uploader: receiptFailingUploader("FFIRST1"),
      }),
    );
    const secondPromise = captureError(
      convert("```dot\nx\n```", {
        signal: controller.signal,
        renderers: [bytesRenderer("second-upload"), secondBlocker.renderer],
        uploader: receiptFailingUploader("FSECOND1"),
      }),
    );
    await Promise.all([firstBlocker.started, secondBlocker.started]);
    controller.abort(sharedReason);

    const first = (await firstPromise) as OperationError;
    const second = (await secondPromise) as OperationError;
    expect(first).not.toBe(second);
    expect(first).not.toBe(sharedReason);
    expect(second).not.toBe(sharedReason);
    expect(first.cause).toBe(sharedReason);
    expect(second.cause).toBe(sharedReason);
    expect(first.receipts.map((receipt) => receipt.fileId)).toEqual(["FFIRST1"]);
    expect(second.receipts.map((receipt) => receipt.fileId)).toEqual(["FSECOND1"]);
    expect(sharedReason.receipts).toEqual([]);

    firstBlocker.release();
    secondBlocker.release();
    await Promise.all([first.settledReceipts, second.settledReceipts]);
  });

  it("clones a collaborator-reused typed error for every conversion", async () => {
    const shared = new OperationAbortedError("shared-renderer");
    const renderer = new FakeImageRenderer({
      id: "shared-error-renderer",
      lang: "dot",
      output: "url",
      error: shared,
    });
    const [first, second] = await Promise.all([
      captureError(convert("```dot\nx\n```", { renderers: [renderer] })),
      captureError(convert("```dot\ny\n```", { renderers: [renderer] })),
    ]);

    expect(first).toBeInstanceOf(OperationAbortedError);
    expect(second).toBeInstanceOf(OperationAbortedError);
    expect(first).not.toBe(second);
    expect(first).not.toBe(shared);
    expect(second).not.toBe(shared);
    expect((first as Error).cause).toBe(shared);
    expect((second as Error).cause).toBe(shared);
    expect(shared.receipts).toEqual([]);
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

class ThrowingUploaderDescriptor implements SlackUploader {
  get upload(): SlackUploader["upload"] {
    throw new Error("uploader getter failed");
  }
}

class SequencedErrorUploader implements SlackUploader {
  private readonly errors: ReadonlyArray<unknown>;
  private calls: number;

  constructor(errors: ReadonlyArray<unknown>) {
    this.errors = errors;
    this.calls = 0;
  }

  upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    const error = this.errors[this.calls];
    this.calls += 1;
    return Promise.reject(error ?? new Error("Unexpected upload call"));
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

function receiptFailingUploader(fileId = "FRECEIPT1"): FakeUploader {
  return new FakeUploader({
    error: new SlackUploadError("private failure", {
      stage: SlackUploadStage.UploadBytes,
      code: "http_503",
      status: 503,
      receipt: uploadReceipt(fileId),
    }),
  });
}

function deferredUploader() {
  const deferred = createDeferred<FakeUploadResult>();
  return {
    ...deferred,
    uploader: new FakeUploader({ resultPromise: deferred.promise }),
  };
}

function blockingRenderer(id = "blocking") {
  const result = createDeferred<null>();
  const started = createDeferred<void>();
  return {
    renderer: new FakeImageRenderer({
      id,
      lang: "dot",
      output: "url",
      resultPromise: result.promise,
      onRender: () => started.resolve(undefined),
    }),
    started: started.promise,
    release: () => result.resolve(null),
  };
}

function slowRenderer() {
  const result = createDeferred<ReturnType<typeof urlResult>>();
  const settled = createDeferred<void>();
  return {
    renderer: new FakeImageRenderer({
      id: "slow",
      lang: "dot",
      resultPromise: result.promise,
      onRender: () => {
        setTimeout(() => {
          settled.resolve(undefined);
          result.resolve(urlResult(VALID_IMAGE_URL));
        }, 50);
      },
    }),
    settled: settled.promise,
  };
}

function createDeferred<T>() {
  let resolvePromise: ((value: T) => void) | undefined;
  let rejectPromise: ((error: unknown) => void) | undefined;
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return {
    promise,
    resolve: (value: T): void => resolvePromise?.(value),
    reject: (error: unknown): void => rejectPromise?.(error),
  };
}

function uploadReceipt(fileId = "FRECEIPT1"): UploadReceipt {
  return {
    kind: "upload",
    provider: "slack",
    phase: UploadPhase.Allocated,
    fileId,
    shared: false,
    processing: UploadProcessing.NotRequested,
    status: 503,
    retryAfterMs: 1_000,
    providerCode: "http_503",
    retrySafety: RetrySafety.MayDuplicate,
  };
}

function bytesRenderer(id: string): FakeImageRenderer {
  return new FakeImageRenderer({
    id,
    lang: "dot",
    output: "bytes",
    result: bytesResult(),
  });
}

async function promptTimeoutError(uploader: FakeUploader): Promise<OperationError> {
  const error = await captureError(
    convert("```dot\nx\n```", {
      timeoutMs: 5,
      renderers: [bytesRenderer("late-bytes")],
      uploader,
    }),
  );
  if (!(error instanceof OperationError)) {
    throw new Error("Expected operation error");
  }
  return error;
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
