import { describe, expect, it } from "vitest";

import { IMAGE_URL_MAX_CHARS } from "../../src/constants.js";
import { ConfigurationError } from "../../src/errors.js";
import { convert } from "../../src/index.js";
import { SlackUploadError, SlackUploadStage } from "../../src/slack.js";
import type { ConversionResult } from "../../src/types.js";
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

  it("rejects a bytes renderer without an uploader as configuration", async () => {
    await expect(
      convert("$$\nx^2\n$$", {
        enableMath: true,
        renderers: [new FakeImageRenderer({ lang: "math", result: bytesResult() })],
      }),
    ).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "bytes_uploader_missing",
      stage: "upload",
    });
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

  it("classifies permanent and transient Slack upload failures", async () => {
    const permanent = new SlackUploadError("private details", {
      stage: SlackUploadStage.GetUploadUrl,
      code: "invalid_auth",
    });
    await expect(
      convert("```dot\ndigraph { a -> b }\n```", {
        renderers: [new FakeImageRenderer({ lang: "dot", result: bytesResult() })],
        uploader: new FakeUploader("F_UNUSED", permanent),
      }),
    ).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "slack_invalid_auth",
      stage: SlackUploadStage.GetUploadUrl,
    });

    const transient = new SlackUploadError("private transport details", {
      stage: SlackUploadStage.UploadBytes,
      status: 503,
      code: "http_503",
      outcome: {
        fileId: "F123",
        allocated: true,
        bytesAccepted: false,
        completed: false,
        shared: false,
        retryMayDuplicate: true,
      },
    });
    const result = await convert("```dot\ndigraph { a -> b }\n```", {
      renderers: [new FakeImageRenderer({ lang: "dot", result: bytesResult() })],
      uploader: new FakeUploader("F_UNUSED", transient),
    });
    const uploadFailure = result.degradations.find((item) => item.code === "http_503");

    expect(uploadFailure).toMatchObject({
      reason: "Slack upload failed",
      stage: SlackUploadStage.UploadBytes,
      retryable: true,
      rendererId: "fake",
      uploadOutcome: {
        fileId: "F123",
        retryMayDuplicate: true,
      },
    });
    expect(JSON.stringify(result.degradations)).not.toContain("private transport details");
  });
});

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
