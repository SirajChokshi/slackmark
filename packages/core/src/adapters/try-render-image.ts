import type { ImageBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import { ConfigurationError, OperationAbortedError } from "../errors.js";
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
  const renderRequest: RenderRequest = {
    ...request,
    signal: ctx.config.signal,
    deadline: ctx.config.deadline,
  };
  const pendingFailures: Degradation[] = [];
  for (const renderer of ctx.config.renderers) {
    throwIfOperationCancelled(renderRequest, "admission");
    let canRender: boolean;
    try {
      canRender = renderer.canRender(renderRequest);
    } catch (error) {
      rethrowConfigurationError(error);
      throwIfOperationCancelled(renderRequest, "capability");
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
    if (ctx.config.uploader === undefined && renderer.output === "bytes") {
      throw new ConfigurationError("Bytes renderer requires an uploader", {
        code: "bytes_uploader_missing",
        stage: "upload",
      });
    }

    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(renderRequest);
    } catch (error) {
      rethrowConfigurationError(error);
      throwIfOperationCancelled(renderRequest, "render");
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
    throwIfOperationCancelled(renderRequest, "render");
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
      throw new ConfigurationError("Bytes renderer requires an uploader", {
        code: "bytes_uploader_missing",
        stage: "upload",
      });
    }

    let uploaded: Awaited<ReturnType<SlackUploader["upload"]>>;
    try {
      uploaded = await uploader.upload(result, {
        signal: renderRequest.signal,
        deadline: renderRequest.deadline,
      });
    } catch (error) {
      rethrowConfigurationError(error);
      throwIfOperationCancelled(renderRequest, "upload");
      if (error instanceof SlackUploadError && isPermanentSlackConfigurationError(error)) {
        throw new ConfigurationError("Slack upload configuration was rejected", {
          code: slackConfigurationCode(error.code),
          stage: error.stage,
          cause: error,
        });
      }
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
          error instanceof SlackUploadError ? error.outcome : undefined,
        ),
      );
      continue;
    }
    throwIfOperationCancelled(renderRequest, "upload");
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
          uploaded.outcome,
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
  uploadOutcome?: Degradation["uploadOutcome"],
): Degradation {
  return {
    nodeType,
    from,
    to: "skip",
    reason,
    path: ctx.path,
    code,
    stage,
    retryable,
    rendererId,
    uploadOutcome,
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

function rethrowConfigurationError(error: unknown): void {
  if (error instanceof ConfigurationError) {
    throw error;
  }
}

function throwIfOperationCancelled(request: RenderRequest, stage: string): void {
  if (request.signal?.aborted === true) {
    throw new OperationAbortedError(stage, { cause: request.signal.reason });
  }
  if (request.deadline !== undefined && Date.now() >= request.deadline) {
    throw new OperationAbortedError(stage);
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

function isPermanentSlackConfigurationError(error: SlackUploadError): boolean {
  return (
    error.code === "invalid_auth" ||
    error.code === "not_authed" ||
    error.code === "missing_scope" ||
    error.code === "channel_not_found"
  );
}

function slackConfigurationCode(code: string | undefined): string {
  switch (code) {
    case "invalid_auth":
    case "not_authed":
      return "slack_invalid_auth";
    case "missing_scope":
      return "slack_missing_scope";
    case "channel_not_found":
      return "slack_invalid_channel";
    case undefined:
    default:
      return "slack_invalid_configuration";
  }
}
