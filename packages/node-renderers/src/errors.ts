export const NodeRenderErrorCode = {
  Aborted: "aborted",
  AssetMissing: "asset_missing",
  BrowserBinaryMissing: "browser_binary_missing",
  BrowserFailed: "browser_failed",
  CleanupFailed: "cleanup_failed",
  CloseFailed: "close_failed",
  ContextFailed: "context_failed",
  Closed: "closed",
  DimensionLimit: "dimension_limit",
  OutputLimit: "output_limit",
  QueueFull: "queue_full",
  RenderFailed: "render_failed",
  SourceLimit: "source_limit",
  Timeout: "timeout",
} as const;

export type NodeRenderErrorCode = (typeof NodeRenderErrorCode)[keyof typeof NodeRenderErrorCode];

export interface NodeRenderErrorOptions {
  readonly stage: string;
  readonly retryable: boolean;
  readonly cause?: unknown;
}

/**
 * Sanitized failure from the Node rendering boundary.
 */
export class NodeRenderError extends Error {
  readonly code: NodeRenderErrorCode;
  readonly stage: string;
  readonly retryable: boolean;

  constructor(
    code: NodeRenderErrorCode,
    message: string,
    options: NodeRenderErrorOptions | unknown = {
      stage: "render",
      retryable: false,
    },
  ) {
    const normalized = isNodeRenderErrorOptions(options)
      ? options
      : { stage: "render", retryable: false, cause: options };
    super(message, normalized.cause === undefined ? undefined : { cause: normalized.cause });
    this.name = "NodeRenderError";
    this.code = code;
    this.stage = normalized.stage;
    this.retryable = normalized.retryable;
  }
}

export function normalizeNodeRenderError(
  error: unknown,
  code: NodeRenderErrorCode,
  message: string,
  stage = "render",
  retryable = false,
): NodeRenderError {
  return error instanceof NodeRenderError
    ? error
    : new NodeRenderError(code, message, { stage, retryable, cause: error });
}

function isNodeRenderErrorOptions(value: unknown): value is NodeRenderErrorOptions {
  return (
    typeof value === "object" &&
    value !== null &&
    "stage" in value &&
    typeof value.stage === "string" &&
    "retryable" in value &&
    typeof value.retryable === "boolean"
  );
}
