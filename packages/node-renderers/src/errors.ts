export const NodeRenderErrorCode = {
  AssetLoadFailed: "asset_load_failed",
  BrowserFailed: "browser_failed",
  Closed: "closed",
  DimensionLimit: "dimension_limit",
  OutputLimit: "output_limit",
  QueueFull: "queue_full",
  RenderFailed: "render_failed",
  SourceLimit: "source_limit",
  Timeout: "timeout",
} as const;

export type NodeRenderErrorCode = (typeof NodeRenderErrorCode)[keyof typeof NodeRenderErrorCode];

/**
 * Sanitized failure from the Node rendering boundary.
 */
export class NodeRenderError extends Error {
  readonly code: NodeRenderErrorCode;

  constructor(code: NodeRenderErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "NodeRenderError";
    this.code = code;
  }
}

export function normalizeNodeRenderError(
  error: unknown,
  code: NodeRenderErrorCode,
  message: string,
): NodeRenderError {
  return error instanceof NodeRenderError ? error : new NodeRenderError(code, message, error);
}
