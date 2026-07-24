import type { ImageBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import { ConfigurationError, OperationError } from "../errors.js";
import { SlackUploadError } from "../slack/slack-upload-error.js";
import type {
  Degradation,
  ImageRenderer,
  RenderRequest,
  SlackUploader,
  StructuredRendererError,
} from "../types.js";

import { clampImageText } from "./inline.js";

const SAFE_METADATA_RE = /^[a-z0-9][a-z0-9._-]*$/u;

/**
 * Try configured renderers in order and turn the first successful result into
 * a Slack image block. Failures stay scoped to the current AST node.
 */
export async function tryRenderImage(
  request: RenderRequest,
  nodeType: string,
  ctx: ConversionContext,
): Promise<ImageBlock | undefined> {
  const pendingFailures: Degradation[] = [];
  for (const renderer of ctx.config.renderers) {
    let canRender: boolean;
    try {
      canRender = renderer.canRender(request);
    } catch (error) {
      rethrowNonDegradationError(error);
      const metadata = rendererFailureMetadata(error, renderer.id, {
        code: "renderer_capability_failed",
        stage: "capability",
        retryable: false,
      });
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.canRender",
          "Renderer capability check failed",
          metadata.code,
          metadata.stage,
          metadata.retryable,
          metadata.rendererId,
        ),
      );
      continue;
    }
    if (!canRender) {
      continue;
    }

    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(request, ctx.config.control);
    } catch (error) {
      rethrowNonDegradationError(error);
      const metadata = rendererFailureMetadata(error, renderer.id, {
        code: "renderer_failed",
        stage: "render",
        retryable: true,
      });
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.render",
          "Renderer failed",
          metadata.code,
          metadata.stage,
          metadata.retryable,
          metadata.rendererId,
        ),
      );
      continue;
    }
    if (result === null) {
      continue;
    }

    if (isUrlRenderResult(result)) {
      if (!isValidSlackRendererImageUrl(result.imageUrl)) {
        const reason =
          result.imageUrl.length > IMAGE_URL_MAX_CHARS
            ? "Renderer URL exceeds 3000 chars"
            : "Renderer URL must be an absolute http or https URL";
        pendingFailures.push(
          createFailure(
            ctx,
            nodeType,
            "image.url",
            reason,
            "invalid_renderer_url",
            "validation",
            false,
            renderer.id,
          ),
        );
        continue;
      }
      return {
        type: "image",
        image_url: result.imageUrl,
        alt_text: clampImageText(result.altText, ctx, "alt_text"),
      };
    }
    if (!isBytesRenderResult(result)) {
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.render",
          "Renderer returned invalid image output",
          "invalid_renderer_output",
          "validation",
          false,
          renderer.id,
        ),
      );
      continue;
    }

    const uploader: SlackUploader | undefined = ctx.config.uploader;
    if (uploader === undefined) {
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.bytes",
          "Renderer returned bytes but no uploader is configured",
          "bytes_uploader_missing",
          "upload",
          false,
          renderer.id,
        ),
      );
      continue;
    }

    let uploaded: Awaited<ReturnType<SlackUploader["upload"]>>;
    try {
      uploaded = await uploader.upload(result, ctx.config.control);
    } catch (error) {
      rethrowNonDegradationError(error);
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.bytes",
          "Slack upload failed",
          error instanceof SlackUploadError
            ? (error.code ?? "slack_upload_failed")
            : "upload_failed",
          error instanceof SlackUploadError ? error.stage : "upload",
          error instanceof SlackUploadError ? error.retryable : true,
          renderer.id,
          error instanceof SlackUploadError ? error.sideEffect : undefined,
        ),
      );
      continue;
    }
    if (uploaded.fileId.trim().length === 0) {
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.bytes",
          "Uploader returned an invalid file ID",
          "invalid_upload_result",
          "validation",
          false,
          renderer.id,
        ),
      );
      continue;
    }
    return {
      type: "image",
      alt_text: clampImageText(result.altText, ctx, "alt_text"),
      slack_file: { id: uploaded.fileId },
    };
  }
  for (const failure of pendingFailures) {
    ctx.degradations.add(failure);
  }
  return undefined;
}

function createFailure(
  ctx: ConversionContext,
  nodeType: string,
  from: string,
  reason: string,
  code: string,
  stage: string,
  retryable: boolean,
  rendererId: string,
  sideEffect?: NonNullable<Degradation["details"]>["sideEffect"],
): Degradation {
  return {
    nodeType,
    from,
    to: "skip",
    reason,
    path: ctx.path,
    details: {
      code,
      stage,
      retryable,
      rendererId,
      sideEffect,
    },
  };
}

function isValidSlackRendererImageUrl(imageUrl: string): boolean {
  if (imageUrl.length === 0 || imageUrl.length > IMAGE_URL_MAX_CHARS) {
    return false;
  }
  try {
    const url = new URL(imageUrl);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function rethrowNonDegradationError(error: unknown): void {
  if (error instanceof ConfigurationError || error instanceof OperationError) {
    throw error;
  }
}

function rendererFailureMetadata(
  error: unknown,
  fallbackRendererId: string,
  fallback: Omit<StructuredRendererError, "rendererId">,
): {
  readonly code: string;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId: string;
} {
  if (isStructuredRendererError(error)) {
    return {
      code: error.code,
      stage: error.stage,
      retryable: error.retryable,
      rendererId: error.rendererId ?? fallbackRendererId,
    };
  }
  return { ...fallback, rendererId: fallbackRendererId };
}

function isStructuredRendererError(error: unknown): error is StructuredRendererError {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const code = "code" in error ? error.code : undefined;
  const stage = "stage" in error ? error.stage : undefined;
  const retryable = "retryable" in error ? error.retryable : undefined;
  const rendererId = "rendererId" in error ? error.rendererId : undefined;
  return (
    isSafeMetadataToken(code) &&
    isSafeMetadataToken(stage) &&
    typeof retryable === "boolean" &&
    (rendererId === undefined || isSafeMetadataToken(rendererId))
  );
}

function isSafeMetadataToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 64 &&
    SAFE_METADATA_RE.test(value)
  );
}

function isUrlRenderResult(
  value: unknown,
): value is { readonly kind: "url"; readonly imageUrl: string; readonly altText: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "url" &&
    "imageUrl" in value &&
    typeof value.imageUrl === "string" &&
    "altText" in value &&
    typeof value.altText === "string"
  );
}

function isBytesRenderResult(value: unknown): value is {
  readonly kind: "bytes";
  readonly data: Uint8Array;
  readonly mimeType: "image/png" | "image/jpeg" | "image/gif";
  readonly filename: string;
  readonly altText: string;
} {
  if (
    typeof value !== "object" ||
    value === null ||
    !("kind" in value) ||
    value.kind !== "bytes" ||
    !("data" in value) ||
    !(value.data instanceof Uint8Array) ||
    !("filename" in value) ||
    typeof value.filename !== "string" ||
    value.filename.trim().length === 0 ||
    !("altText" in value) ||
    typeof value.altText !== "string" ||
    !("mimeType" in value)
  ) {
    return false;
  }
  return (
    value.mimeType === "image/png" ||
    value.mimeType === "image/jpeg" ||
    value.mimeType === "image/gif"
  );
}
