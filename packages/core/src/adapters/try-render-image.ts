import type { ImageBlock } from "../blocks/types.js";
import { isValidSlackHttpUrl } from "../blocks/slack-url.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { throwIfOperationEnded } from "../budget/operation-scope.js";
import {
  IMAGE_URL_MAX_CHARS,
  RENDERED_IMAGE_FILENAME_MAX_CHARS,
  RENDERED_IMAGE_MAX_BYTES,
  SLACK_FILE_ID_MAX_CHARS,
} from "../constants.js";
import {
  ConfigurationError,
  attachReceipts,
  cloneConfigurationError,
  cloneOperationError,
  isConfigurationError,
  isOperationError,
} from "../errors.js";
import { isSlackUploadError } from "../slack/slack-upload-error.js";
import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type Degradation,
  type ImageRenderer,
  type RenderRequest,
  type SlackUploader,
  type StructuredRendererError,
  type UploadReceipt,
} from "../types.js";

import { clampImageText } from "./inline.js";

const SAFE_METADATA_RE = /^[a-z0-9][a-z0-9._-]*$/u;
const SAFE_FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;
const SLACK_FILE_ID_RE = /^[A-Z][A-Z0-9]{1,254}$/u;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10] as const;
const GIF87A_SIGNATURE = [71, 73, 70, 56, 55, 97] as const;
const GIF89A_SIGNATURE = [71, 73, 70, 56, 57, 97] as const;

type ValidRenderResult =
  | {
      readonly kind: "url";
      readonly imageUrl: string;
      readonly altText: string | undefined;
    }
  | {
      readonly kind: "bytes";
      readonly image: BytesImage;
      readonly altText: string | undefined;
    };

type RenderInspection =
  | { readonly kind: "decline" }
  | { readonly kind: "valid"; readonly result: ValidRenderResult }
  | { readonly kind: "invalid"; readonly reason: string; readonly code: string };

/**
 * Try configured renderers in order and turn the first successful result into
 * a Slack image block. Attempt failures are emitted only on terminal fallback.
 */
export async function tryRenderImage(
  request: RenderRequest,
  nodeType: string,
  ctx: ConversionContext,
): Promise<ImageBlock | undefined> {
  const pendingFailures: Degradation[] = [];
  let missingUploaderRendererId: string | undefined;

  for (const renderer of ctx.config.renderers) {
    throwIfOperationEnded(ctx.config.operation, "renderer_admission");
    let capability: unknown;
    try {
      capability = renderer.canRender(request);
    } catch (error) {
      throwIfOperationEnded(ctx.config.operation, "renderer_admission");
      rethrowNonDegradationError(error, ctx);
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
          metadata,
        ),
      );
      continue;
    }
    throwIfOperationEnded(ctx.config.operation, "renderer_admission");
    if (typeof capability !== "boolean") {
      observeThenableRejection(capability);
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.canRender",
          "Renderer capability check returned a non-boolean result",
          {
            code: "invalid_renderer_capability_result",
            stage: "capability",
            retryable: false,
            rendererId: renderer.id,
          },
        ),
      );
      continue;
    }
    if (!capability) {
      continue;
    }

    let rawResult: unknown;
    try {
      rawResult = await renderer.render(request, ctx.config.operation);
    } catch (error) {
      // A renderer can reject in the same turn that the operation expires.
      // Operation control flow wins deterministically over renderer failure
      // routing, matching the fulfilled-render path below.
      throwIfOperationEnded(ctx.config.operation, "render");
      rethrowNonDegradationError(error, ctx);
      const metadata = rendererFailureMetadata(error, renderer.id, {
        code: "renderer_failed",
        stage: "render",
        retryable: true,
      });
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.render", "Renderer failed", metadata),
      );
      continue;
    }
    throwIfOperationEnded(ctx.config.operation, "render");

    const inspection = inspectRenderResult(rawResult, renderer.output);
    if (inspection.kind === "decline") {
      continue;
    }
    if (inspection.kind === "invalid") {
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.render", inspection.reason, {
          code: inspection.code,
          stage: "validation",
          retryable: false,
          rendererId: renderer.id,
        }),
      );
      continue;
    }

    const result = inspection.result;
    if (result.kind === "url") {
      const urlError = validateRendererUrl(result.imageUrl);
      if (urlError !== undefined) {
        pendingFailures.push(
          createFailure(ctx, nodeType, "image.url", urlError, {
            code: "invalid_renderer_url",
            stage: "validation",
            retryable: false,
            rendererId: renderer.id,
          }),
        );
        continue;
      }
      return {
        type: "image",
        image_url: result.imageUrl,
        alt_text: clampImageText(result.altText ?? request.altText, ctx, "alt_text"),
      };
    }

    const uploader = ctx.config.uploader;
    if (uploader === undefined) {
      missingUploaderRendererId ??= renderer.id;
      continue;
    }

    const upload = await uploadImage(uploader, result.image, renderer, nodeType, ctx);
    if (upload.ok) {
      return {
        type: "image",
        alt_text: clampImageText(result.altText ?? request.altText, ctx, "alt_text"),
        slack_file: { id: upload.fileId },
      };
    }
    pendingFailures.push(upload.failure);
  }

  if (missingUploaderRendererId !== undefined) {
    throwIfOperationEnded(ctx.config.operation, "renderer_admission");
    throw new ConfigurationError(
      `Renderer "${missingUploaderRendererId}" returned bytes but no uploader was configured`,
      {
        code: "bytes_uploader_missing",
        stage: "upload",
      },
    );
  }
  for (const failure of pendingFailures) {
    ctx.degradations.add(failure);
  }
  return undefined;
}

async function uploadImage(
  uploader: SlackUploader,
  image: BytesImage,
  renderer: ImageRenderer,
  nodeType: string,
  ctx: ConversionContext,
): Promise<
  | { readonly ok: true; readonly fileId: string }
  | { readonly ok: false; readonly failure: Degradation }
> {
  let rawUpload: unknown;
  try {
    rawUpload = await uploader.upload(image, ctx.config.operation);
  } catch (error) {
    for (const receipt of receiptsFromUploadError(error, renderer.id, image.filename)) {
      ctx.receipts.add(receipt);
    }
    throwIfOperationEnded(ctx.config.operation, "upload");
    rethrowNonDegradationError(error, ctx);
    const metadata = uploadFailureMetadata(error, renderer.id);
    return {
      ok: false,
      failure: createFailure(ctx, nodeType, "image.bytes", "Image upload failed", {
        ...metadata,
      }),
    };
  }
  const upload = inspectUploadResult(rawUpload, renderer.id, image.filename);
  ctx.receipts.add(upload.receipt);
  throwIfOperationEnded(ctx.config.operation, "upload");
  if (!upload.valid) {
    return {
      ok: false,
      failure: createFailure(ctx, nodeType, "image.bytes", "Uploader returned an invalid result", {
        code: "invalid_upload_result",
        stage: "validation",
        retryable: false,
        rendererId: renderer.id,
      }),
    };
  }
  return { ok: true, fileId: upload.fileId };
}

function uploadFailureMetadata(
  error: unknown,
  rendererId: string,
): {
  readonly code: string;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId: string;
} {
  if (isSlackUploadError(error)) {
    return {
      code: error.code ?? "slack_upload_failed",
      stage: error.stage,
      retryable: error.retryable,
      rendererId,
    };
  }
  if (typeof error === "object" && error !== null) {
    try {
      const code = Reflect.get(error, "code");
      const stage = Reflect.get(error, "stage");
      const retryable = Reflect.get(error, "retryable");
      if (
        isSafeMetadataToken(code) &&
        isSafeMetadataToken(stage) &&
        typeof retryable === "boolean"
      ) {
        return { code, stage, retryable, rendererId };
      }
    } catch {
      // Unknown errors use conservative upload metadata below.
    }
  }
  return {
    code: "upload_failed",
    stage: "upload",
    retryable: true,
    rendererId,
  };
}

function inspectRenderResult(
  value: unknown,
  declaredOutput: ImageRenderer["output"],
): RenderInspection {
  if (value === null) {
    return { kind: "decline" };
  }
  if ((typeof value !== "object" && typeof value !== "function") || value === null) {
    return invalidRenderResult("Renderer returned a non-object result");
  }
  try {
    const kind = Reflect.get(value, "kind");
    if (kind !== "url" && kind !== "bytes") {
      return invalidRenderResult("Renderer returned an unknown image kind");
    }
    if (
      (declaredOutput === "url" && kind !== "url") ||
      (declaredOutput === "bytes" && kind !== "bytes")
    ) {
      return {
        kind: "invalid",
        reason: "Renderer result does not match its declared output",
        code: "renderer_output_mismatch",
      };
    }
    const altText = Reflect.get(value, "altText");
    if (altText !== undefined && typeof altText !== "string") {
      return invalidRenderResult("Renderer altText override must be a string");
    }
    if (kind === "url") {
      const imageUrl = Reflect.get(value, "imageUrl");
      return typeof imageUrl === "string"
        ? { kind: "valid", result: { kind, imageUrl, altText } }
        : invalidRenderResult("Renderer URL result is missing imageUrl");
    }
    const data = Reflect.get(value, "data");
    const mimeType = Reflect.get(value, "mimeType");
    const filename = Reflect.get(value, "filename");
    if (
      !(data instanceof Uint8Array) ||
      (mimeType !== "image/png" && mimeType !== "image/jpeg" && mimeType !== "image/gif") ||
      typeof filename !== "string"
    ) {
      return invalidRenderResult("Renderer byte result is malformed");
    }
    const byteError = validateBytes(data, mimeType, filename);
    if (byteError !== undefined) {
      return invalidRenderResult(byteError);
    }
    return {
      kind: "valid",
      result: {
        kind,
        image: { kind, data, mimeType, filename },
        altText,
      },
    };
  } catch {
    return invalidRenderResult("Renderer result properties could not be read");
  }
}

function invalidRenderResult(reason: string): RenderInspection {
  return { kind: "invalid", reason, code: "invalid_renderer_output" };
}

function observeThenableRejection(value: unknown): void {
  if ((typeof value !== "object" && typeof value !== "function") || value === null) {
    return;
  }
  try {
    const then = Reflect.get(value, "then");
    if (typeof then === "function") {
      void Promise.resolve(value).catch(() => undefined);
    }
  } catch {
    // Reading a hostile thenable is itself the invalid capability result.
  }
}

function validateRendererUrl(imageUrl: string): string | undefined {
  if (imageUrl.length === 0 || imageUrl.length > IMAGE_URL_MAX_CHARS) {
    return "Renderer URL is empty or exceeds Slack's 3000-character limit";
  }
  if (!isValidSlackHttpUrl(imageUrl)) {
    return "Renderer URL must be absolute HTTP(S) without Slack delimiters, whitespace, or controls";
  }
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== "https:") {
      return "Renderer URL must use HTTPS";
    }
    if (url.username.length > 0 || url.password.length > 0) {
      return "Renderer URL must not contain credentials";
    }
    return undefined;
  } catch {
    return "Renderer URL must be absolute";
  }
}

function validateBytes(
  data: Uint8Array,
  mimeType: BytesImage["mimeType"],
  filename: string,
): string | undefined {
  if (data.byteLength === 0 || data.byteLength > RENDERED_IMAGE_MAX_BYTES) {
    return "Renderer bytes must be nonempty and at most 10 MiB";
  }
  if (
    filename.length === 0 ||
    filename.length > RENDERED_IMAGE_FILENAME_MAX_CHARS ||
    filename !== filename.trim() ||
    !SAFE_FILENAME_RE.test(filename) ||
    filename.includes("..")
  ) {
    return "Renderer filename is unsafe";
  }
  switch (mimeType) {
    case "image/png":
      return hasSignature(data, PNG_SIGNATURE) ? undefined : "PNG signature does not match MIME";
    case "image/jpeg":
      return data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
        ? undefined
        : "JPEG signature does not match MIME";
    case "image/gif":
      return hasSignature(data, GIF87A_SIGNATURE) || hasSignature(data, GIF89A_SIGNATURE)
        ? undefined
        : "GIF signature does not match MIME";
  }
  return "Renderer MIME type is unsupported";
}

function hasSignature(data: Uint8Array, signature: ReadonlyArray<number>): boolean {
  if (data.byteLength < signature.length) {
    return false;
  }
  return signature.every((byte, index) => data[index] === byte);
}

function inspectUploadResult(
  value: unknown,
  rendererId: string,
  filename: string,
):
  | {
      readonly valid: true;
      readonly fileId: string;
      readonly receipt: UploadReceipt;
    }
  | { readonly valid: false; readonly receipt: UploadReceipt } {
  try {
    if ((typeof value !== "object" && typeof value !== "function") || value === null) {
      return { valid: false, receipt: unknownReceipt(rendererId, filename) };
    }
    const rawFileId = Reflect.get(value, "fileId");
    const rawReceipt = Reflect.get(value, "receipt");
    const fileId = normalizeFileId(rawFileId);
    const receipt = normalizeReceipt(rawReceipt, rendererId, filename);
    if (fileId === undefined || receipt === undefined) {
      return {
        valid: false,
        receipt: receipt ?? unknownReceipt(rendererId, filename),
      };
    }
    if (receipt.fileId !== undefined && receipt.fileId !== fileId) {
      return {
        valid: false,
        receipt: Object.freeze({
          ...receipt,
          providerCode: "receipt_file_id_mismatch",
          retrySafety: RetrySafety.MayDuplicate,
        }),
      };
    }
    return {
      valid: true,
      fileId,
      receipt: receipt.fileId === undefined ? Object.freeze({ ...receipt, fileId }) : receipt,
    };
  } catch {
    return { valid: false, receipt: unknownReceipt(rendererId, filename) };
  }
}

function normalizeFileId(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length <= SLACK_FILE_ID_MAX_CHARS && SLACK_FILE_ID_RE.test(normalized)
    ? normalized
    : undefined;
}

function normalizeReceipt(
  value: unknown,
  rendererId: string,
  filename: string,
): UploadReceipt | undefined {
  if ((typeof value !== "object" && typeof value !== "function") || value === null) {
    return undefined;
  }
  try {
    const kind = Reflect.get(value, "kind");
    const provider = Reflect.get(value, "provider");
    const phase = Reflect.get(value, "phase");
    const fileIdValue = Reflect.get(value, "fileId");
    const shared = Reflect.get(value, "shared");
    const processing = Reflect.get(value, "processing");
    const status = Reflect.get(value, "status");
    const retryAfterMs = Reflect.get(value, "retryAfterMs");
    const providerCode = Reflect.get(value, "providerCode");
    const retrySafety = Reflect.get(value, "retrySafety");
    const fileId = fileIdValue === undefined ? undefined : normalizeFileId(fileIdValue);
    if (
      kind !== "upload" ||
      !isSafeMetadataToken(provider) ||
      !isUploadPhase(phase) ||
      (fileIdValue !== undefined && fileId === undefined) ||
      typeof shared !== "boolean" ||
      !isUploadProcessing(processing) ||
      (status !== undefined && (!Number.isInteger(status) || status < 0)) ||
      (retryAfterMs !== undefined && (!Number.isFinite(retryAfterMs) || retryAfterMs < 0)) ||
      (providerCode !== undefined && !isSafeMetadataToken(providerCode)) ||
      !isRetrySafety(retrySafety)
    ) {
      return undefined;
    }
    return Object.freeze({
      kind,
      provider,
      rendererId,
      filename,
      phase,
      fileId,
      shared,
      processing,
      status,
      retryAfterMs,
      providerCode,
      retrySafety,
    });
  } catch {
    return undefined;
  }
}

function receiptsFromUploadError(
  error: unknown,
  rendererId: string,
  filename: string,
): ReadonlyArray<UploadReceipt> {
  if (isSlackUploadError(error)) {
    return [
      normalizeReceipt(error.receipt, rendererId, filename) ?? unknownReceipt(rendererId, filename),
    ];
  }
  try {
    const receipts = Reflect.get(error as object, "receipts");
    if (Array.isArray(receipts)) {
      const normalizedReceipts: UploadReceipt[] = [];
      for (const receipt of receipts) {
        const normalized = normalizeReceipt(receipt, rendererId, filename);
        if (normalized !== undefined) {
          normalizedReceipts.push(normalized);
        }
      }
      if (normalizedReceipts.length > 0) {
        return normalizedReceipts;
      }
    }
  } catch {
    // Unknown uploader errors receive a conservative receipt below.
  }
  return [unknownReceipt(rendererId, filename)];
}

function unknownReceipt(rendererId: string, filename: string): UploadReceipt {
  return Object.freeze({
    kind: "upload",
    provider: "unknown",
    rendererId,
    filename,
    phase: UploadPhase.Unknown,
    fileId: undefined,
    shared: false,
    processing: UploadProcessing.Unverified,
    status: undefined,
    retryAfterMs: undefined,
    providerCode: undefined,
    retrySafety: RetrySafety.MayDuplicate,
  });
}

function createFailure(
  ctx: ConversionContext,
  nodeType: string,
  from: string,
  reason: string,
  metadata: {
    readonly code: string;
    readonly stage: string;
    readonly retryable: boolean;
    readonly rendererId: string;
  },
): Degradation {
  return {
    nodeType,
    from,
    to: "skip",
    reason,
    path: ctx.path,
    details: metadata,
  };
}

function rethrowNonDegradationError(error: unknown, ctx: ConversionContext): void {
  if (isConfigurationError(error)) {
    throw attachReceipts(
      cloneConfigurationError(error),
      ctx.receipts.all(),
      ctx.receipts.settled(),
    );
  }
  if (isOperationError(error)) {
    throw attachReceipts(
      cloneOperationError(error, "renderer"),
      ctx.receipts.all(),
      ctx.receipts.settled(),
    );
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
  try {
    const code = Reflect.get(error, "code");
    const stage = Reflect.get(error, "stage");
    const retryable = Reflect.get(error, "retryable");
    const rendererId = Reflect.get(error, "rendererId");
    return (
      isSafeMetadataToken(code) &&
      isSafeMetadataToken(stage) &&
      typeof retryable === "boolean" &&
      (rendererId === undefined || isSafeMetadataToken(rendererId))
    );
  } catch {
    return false;
  }
}

function isSafeMetadataToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 64 &&
    SAFE_METADATA_RE.test(value)
  );
}

function isUploadPhase(value: unknown): value is UploadReceipt["phase"] {
  return (
    value === UploadPhase.Requested ||
    value === UploadPhase.Allocated ||
    value === UploadPhase.Uploaded ||
    value === UploadPhase.Completed ||
    value === UploadPhase.Shared ||
    value === UploadPhase.Unknown
  );
}

function isUploadProcessing(value: unknown): value is UploadReceipt["processing"] {
  return (
    value === UploadProcessing.NotRequested ||
    value === UploadProcessing.Pending ||
    value === UploadProcessing.Verified ||
    value === UploadProcessing.Unverified
  );
}

function isRetrySafety(value: unknown): value is UploadReceipt["retrySafety"] {
  return (
    value === RetrySafety.Never || value === RetrySafety.Safe || value === RetrySafety.MayDuplicate
  );
}
