import { createHash } from "node:crypto";

import { NodeRenderError, NodeRenderErrorCode, NodeRenderStage } from "./errors.js";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const PNG_HEADER_BYTES = 24;
const PNG_IHDR = new Uint8Array([73, 72, 68, 82]);
const PNG_IHDR_OFFSET = 12;

export interface ImageLimits {
  readonly maxOutputBytes: number;
  readonly maxWidth: number;
  readonly maxHeight: number;
}

export function deterministicPngFilename(
  prefix: string,
  source: string,
  optionsFingerprint: string,
): string {
  const digest = createHash("sha256")
    .update(prefix)
    .update("\0")
    .update(optionsFingerprint)
    .update("\0")
    .update(source)
    .digest("hex")
    .slice(0, 16);
  return `${prefix}-${digest}.png`;
}

export function assertSourceLimit(source: string, maxSourceChars: number): void {
  if (source.length > maxSourceChars) {
    throw new NodeRenderError(
      NodeRenderErrorCode.SourceLimit,
      `Render source exceeds ${String(maxSourceChars)} characters`,
      { stage: NodeRenderStage.SourceValidation, retryable: false },
    );
  }
}

export function assertPngLimits(data: Uint8Array, limits: ImageLimits): void {
  if (data.byteLength > limits.maxOutputBytes) {
    throw new NodeRenderError(
      NodeRenderErrorCode.OutputLimit,
      `Rendered image exceeds ${String(limits.maxOutputBytes)} bytes`,
      { stage: NodeRenderStage.OutputValidation, retryable: false },
    );
  }
  const dimensions = readPngDimensions(data);
  if (dimensions === undefined) {
    throw new NodeRenderError(
      NodeRenderErrorCode.RenderFailed,
      "Renderer returned invalid PNG data",
      { stage: NodeRenderStage.OutputValidation, retryable: false },
    );
  }
  if (dimensions.width > limits.maxWidth || dimensions.height > limits.maxHeight) {
    throw new NodeRenderError(
      NodeRenderErrorCode.DimensionLimit,
      `Rendered image exceeds ${String(limits.maxWidth)}x${String(limits.maxHeight)} pixels`,
      { stage: NodeRenderStage.Layout, retryable: false },
    );
  }
}

function readPngDimensions(
  data: Uint8Array,
): { readonly width: number; readonly height: number } | undefined {
  if (data.byteLength < PNG_HEADER_BYTES) {
    return undefined;
  }
  for (const [index, byte] of PNG_SIGNATURE.entries()) {
    if (data[index] !== byte) {
      return undefined;
    }
  }
  for (const [index, byte] of PNG_IHDR.entries()) {
    if (data[PNG_IHDR_OFFSET + index] !== byte) {
      return undefined;
    }
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const width = view.getUint32(PNG_WIDTH_OFFSET);
  const height = view.getUint32(PNG_HEIGHT_OFFSET);
  return width > 0 && height > 0 ? { width, height } : undefined;
}
