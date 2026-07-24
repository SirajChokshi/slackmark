import { describe, expect, it } from "vitest";

import { IMAGE_URL_MAX_CHARS } from "../../src/constants.js";
import { ConfigurationError, OperationDeadlineExceededError } from "../../src/errors.js";
import { convert } from "../../src/index.js";
import { SlackUploadError, SlackUploadStage } from "../../src/slack.js";
import type {
  BytesImage,
  ConversionResult,
  ImageRenderer,
  OperationControl,
  RenderRequest,
  SlackUploader,
} from "../../src/types.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import { FakeUploader } from "../fakes/fake-uploader.js";

const VALID_IMAGE_URL = "https://cdn.example.com/rendered.png";

interface RecoveryScenario {
  readonly renderer: FakeImageRenderer;
  readonly uploader: FakeUploader | undefined;
}

describe("renderer failure truthfulness", () => {
  it("discards every buffered attempt failure when a later renderer succeeds", async () => {
    const byteResult = bytesResult();
    const scenarios: ReadonlyArray<RecoveryScenario> = [
      {
        renderer: new FakeImageRenderer({
          lang: "dot",
          canRenderError: new Error("capability boom"),
        }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({
          lang: "dot",
          error: new Error("render boom"),
        }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({ lang: "dot", result: null }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({
          lang: "dot",
          result: urlResult(`https://example.com/${"x".repeat(IMAGE_URL_MAX_CHARS)}`),
        }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({
          lang: "dot",
          result: urlResult("data:image/png;base64,AAAA"),
        }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({ lang: "dot", result: byteResult }),
        uploader: new FakeUploader("F_UNUSED", new Error("upload boom")),
      },
      {
        renderer: new FakeImageRenderer({ lang: "dot", result: byteResult }),
        uploader: undefined,
      },
    ];

    for (const scenario of scenarios) {
      const succeeding = new FakeImageRenderer({
        lang: "dot",
        result: urlResult(VALID_IMAGE_URL),
      });
      const result = await convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [scenario.renderer, succeeding],
        uploader: scenario.uploader,
      });

      validateBlocks(result.blocks);
      expect(requireImageUrl(result)).toBe(VALID_IMAGE_URL);
      expect(failureDegradations(result)).toEqual([]);
      expect(result.degradations).toEqual([]);
    }
  });

  it("rejects non-http and relative URLs but stays clean after valid recovery", async () => {
    const invalidRenderers = [
      new FakeImageRenderer({ lang: "dot", result: urlResult("data:image/png;base64,AAAA") }),
      new FakeImageRenderer({ lang: "dot", result: urlResult("../diagram.png") }),
      new FakeImageRenderer({ lang: "dot", result: urlResult("ftp://example.com/diagram.png") }),
    ];
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        ...invalidRenderers,
        new FakeImageRenderer({ lang: "dot", result: urlResult(VALID_IMAGE_URL) }),
      ],
    });

    validateBlocks(result.blocks);
    expect(requireImageUrl(result)).toBe(VALID_IMAGE_URL);
    expect(result.degradations).toEqual([]);
  });

  it("flushes all invalid URL failures when the chain falls back", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult("data:image/png;base64,AAAA"),
        }),
        new FakeImageRenderer({ lang: "dot", result: urlResult("/diagram.png") }),
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult("ftp://example.com/diagram.png"),
        }),
      ],
    });

    validateBlocks(result.blocks);
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(failureDegradations(result)).toHaveLength(3);
    expect(
      failureDegradations(result).every((item) => item.reason.includes("absolute http or https")),
    ).toBe(true);
  });

  it("flushes every attempt failure only after the whole chain fails", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          canRenderError: new Error("capability boom"),
        }),
        new FakeImageRenderer({ lang: "dot", error: new Error("render boom") }),
        new FakeImageRenderer({ lang: "dot", result: null }),
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult(`https://example.com/${"x".repeat(IMAGE_URL_MAX_CHARS)}`),
        }),
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult("data:image/png;base64,AAAA"),
        }),
      ],
    });

    validateBlocks(result.blocks);
    expect(hasPreformattedBlock(result)).toBe(true);
    expect(failureDegradations(result)).toHaveLength(4);
    expect(failureDegradations(result).every((item) => item.to === "skip")).toBe(true);
  });

  it("keeps math render and uploader failures local and truthful", async () => {
    const scenarios: ReadonlyArray<RecoveryScenario> = [
      {
        renderer: new FakeImageRenderer({
          lang: "math",
          error: new Error("math render boom"),
        }),
        uploader: undefined,
      },
      {
        renderer: new FakeImageRenderer({ lang: "math", result: bytesResult() }),
        uploader: new FakeUploader("F_UNUSED", new Error("math upload boom")),
      },
    ];

    for (const scenario of scenarios) {
      const result = await convert("$$\nx^2\n$$", {
        enableMath: true,
        renderers: [scenario.renderer],
        uploader: scenario.uploader,
      });

      validateBlocks(result.blocks);
      expect(hasPreformattedBlock(result)).toBe(true);
      expect(failureDegradations(result)).toHaveLength(1);
      expect(
        result.degradations.some(
          (item) => item.nodeType === "math" && item.to === "rich_text_preformatted",
        ),
      ).toBe(true);
    }
  });

  it("continues to fallback when a bytes result has no uploader", async () => {
    const result = await convert("$$\nx^2\n$$", {
      enableMath: true,
      renderers: [new FakeImageRenderer({ lang: "math", result: bytesResult() })],
    });

    expect(hasPreformattedBlock(result)).toBe(true);
    expect(failureDegradations(result)).toContainEqual(
      expect.objectContaining({
        reason: "Renderer returned bytes but no uploader is configured",
        details: expect.objectContaining({
          code: "bytes_uploader_missing",
          stage: "upload",
          retryable: false,
          rendererId: "fake",
        }),
      }),
    );
  });

  it("does not require an uploader when byte renderers cannot handle the node", async () => {
    const result = await convert("```ts\nconst answer = 42;\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "math",
          result: bytesResult(),
        }),
      ],
    });

    expect(hasPreformattedBlock(result)).toBe(true);
    expect(result.degradations).toEqual([]);
  });

  it("accepts a URL result without predeclared output metadata", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          result: urlResult(VALID_IMAGE_URL),
        }),
      ],
    });

    expect(requireImageUrl(result)).toBe(VALID_IMAGE_URL);
  });

  it("preserves validated structured renderer metadata", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          error: new StructuredTestError(),
        }),
      ],
    });

    expect(failureDegradations(result)).toContainEqual(
      expect.objectContaining({
        reason: "Renderer failed",
        details: expect.objectContaining({
          code: "dimension_limit",
          stage: "layout",
          retryable: false,
          rendererId: "structured-test",
        }),
      }),
    );
  });

  it("keeps unknown renderer errors on safe fallback metadata", async () => {
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [
        new FakeImageRenderer({
          lang: "dot",
          error: new Error("TOP_SECRET_UNKNOWN_ERROR"),
        }),
      ],
    });

    expect(failureDegradations(result)).toContainEqual(
      expect.objectContaining({
        details: expect.objectContaining({
          code: "renderer_failed",
          stage: "render",
          retryable: true,
          rendererId: "fake",
        }),
      }),
    );
    expect(JSON.stringify(result.degradations)).not.toContain("TOP_SECRET_UNKNOWN_ERROR");
  });

  it("propagates deadline errors raised by renderer and uploader execution seams", async () => {
    await expect(
      convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [new SlowUrlRenderer()],
        control: { signal: undefined, deadlineMs: Date.now() + 50 },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "render",
    });

    await expect(
      convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [
          new FakeImageRenderer({
            lang: "dot",
            result: bytesResult(),
          }),
        ],
        uploader: new SlowUploader(),
        control: { signal: undefined, deadlineMs: Date.now() + 50 },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "upload",
    });
  });

  it("propagates typed renderer and uploader configuration failures", async () => {
    const rendererError = new ConfigurationError("renderer setup is invalid");
    await expect(
      convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [
          new FakeImageRenderer({
            lang: "dot",
            error: rendererError,
          }),
        ],
      }),
    ).rejects.toBe(rendererError);

    const uploaderError = new ConfigurationError("uploader setup is invalid");
    await expect(
      convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [new FakeImageRenderer({ lang: "dot", result: bytesResult() })],
        uploader: new FakeUploader("F_UNUSED", uploaderError),
      }),
    ).rejects.toBe(uploaderError);
  });

  it("keeps Slack authentication and transport failures as scoped degradations", async () => {
    const permanent = new SlackUploadError("private details", {
      stage: SlackUploadStage.GetUploadUrl,
      code: "invalid_auth",
    });
    const authResult = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", result: bytesResult() })],
      uploader: new FakeUploader("F_UNUSED", permanent),
    });
    expect(authResult.degradations).toContainEqual(
      expect.objectContaining({
        reason: "Slack upload failed",
        details: expect.objectContaining({
          code: "invalid_auth",
          stage: SlackUploadStage.GetUploadUrl,
          retryable: false,
        }),
      }),
    );

    const transient = new SlackUploadError("private transport details", {
      stage: SlackUploadStage.UploadBytes,
      status: 503,
      code: "http_503",
      sideEffect: {
        fileId: "F123",
        state: "allocated",
        retryMayDuplicate: true,
      },
    });
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", result: bytesResult() })],
      uploader: new FakeUploader("F_UNUSED", transient),
    });
    const uploadFailure = result.degradations.find((item) => item.details?.code === "http_503");

    expect(uploadFailure).toMatchObject({
      reason: "Slack upload failed",
      details: {
        stage: SlackUploadStage.UploadBytes,
        retryable: true,
        rendererId: "fake",
        sideEffect: {
          fileId: "F123",
          state: "allocated",
          retryMayDuplicate: true,
        },
      },
    });
    expect(JSON.stringify(result.degradations)).not.toContain("private transport details");
  });
});

class StructuredTestError extends Error {
  readonly code: string;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId: string;

  constructor() {
    super("private structured details");
    this.code = "dimension_limit";
    this.stage = "layout";
    this.retryable = false;
    this.rendererId = "structured-test";
  }
}

class SlowUrlRenderer implements ImageRenderer {
  readonly id: string;

  constructor() {
    this.id = "slow-url";
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "dot";
  }

  async render(
    request: RenderRequest,
    control: OperationControl,
  ): Promise<{ readonly kind: "url"; readonly imageUrl: string; readonly altText: string }> {
    await wait(150);
    if (control.deadlineMs !== undefined && Date.now() >= control.deadlineMs) {
      throw new OperationDeadlineExceededError("render");
    }
    return { kind: "url", imageUrl: VALID_IMAGE_URL, altText: request.altText };
  }
}

class SlowUploader implements SlackUploader {
  async upload(
    _image: BytesImage,
    control: OperationControl,
  ): Promise<{ readonly fileId: string }> {
    await wait(150);
    if (control.deadlineMs !== undefined && Date.now() >= control.deadlineMs) {
      throw new OperationDeadlineExceededError("upload");
    }
    return { fileId: "F_SLOW" };
  }
}

function urlResult(imageUrl: string): {
  readonly kind: "url";
  readonly imageUrl: string;
  readonly altText: string;
} {
  return { kind: "url", imageUrl, altText: "rendered diagram" };
}

function bytesResult(): {
  readonly kind: "bytes";
  readonly data: Uint8Array;
  readonly mimeType: "image/png";
  readonly filename: string;
  readonly altText: string;
} {
  return {
    kind: "bytes",
    data: new Uint8Array([137, 80, 78, 71]),
    mimeType: "image/png",
    filename: "rendered.png",
    altText: "rendered diagram",
  };
}

function failureDegradations(result: ConversionResult): ConversionResult["degradations"] {
  return result.degradations.filter((item) => item.from.startsWith("image."));
}

function requireImageUrl(result: ConversionResult): string {
  const image = result.blocks.find((block) => block.type === "image");
  if (image?.type !== "image" || image.image_url === undefined) {
    throw new Error("Expected URL image block");
  }
  return image.image_url;
}

function hasPreformattedBlock(result: ConversionResult): boolean {
  return result.blocks.some(
    (block) =>
      block.type === "rich_text" &&
      block.elements.some((element) => element.type === "rich_text_preformatted"),
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
