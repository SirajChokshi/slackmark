import type { ImageBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import { ConfigurationError, OperationAbortedError } from "../errors.js";
import { SlackUploadError } from "../slack/slack-upload-error.js";
import type { Degradation, ImageRenderer, RenderRequest, SlackUploader } from "../types.js";

import { clampImageText } from "./inline.js";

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
  if (
    ctx.config.uploader === undefined &&
    ctx.config.renderers.some((renderer) => renderer.output !== "url")
  ) {
    throw new ConfigurationError("Bytes renderer requires an uploader", {
      code: "bytes_uploader_missing",
      stage: "upload",
    });
  }
  const pendingFailures: Degradation[] = [];
  for (const renderer of ctx.config.renderers) {
    throwIfAborted(renderRequest);
    let canRender: boolean;
    try {
      canRender = renderer.canRender(renderRequest);
    } catch (error) {
      rethrowConfigurationError(error);
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.canRender",
          "Renderer capability check failed",
          "renderer_capability_failed",
          "capability",
          false,
          renderer.id,
        ),
      );
      continue;
    }
    if (!canRender) {
      continue;
    }

    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(renderRequest);
    } catch (error) {
      rethrowConfigurationError(error);
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.render",
          "Renderer failed",
          "renderer_failed",
          "render",
          true,
          renderer.id,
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

function throwIfAborted(request: RenderRequest): void {
  if (request.signal?.aborted === true) {
    throw new OperationAbortedError("admission", { cause: request.signal.reason });
  }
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
