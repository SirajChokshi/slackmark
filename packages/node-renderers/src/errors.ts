import { OperationError, type StructuredRendererError } from "slackmark";

export const NodeRenderErrorCode = {
  AssetMissing: "asset_missing",
  BrowserBinaryMissing: "browser_binary_missing",
  BrowserFailed: "browser_failed",
  CleanupFailed: "cleanup_failed",
  CloseFailed: "close_failed",
  ContextFailed: "context_failed",
  DimensionLimit: "dimension_limit",
  OutputLimit: "output_limit",
  QueueFull: "queue_full",
  RenderFailed: "render_failed",
  SourceLimit: "source_limit",
} as const;

export type NodeRenderErrorCode = (typeof NodeRenderErrorCode)[keyof typeof NodeRenderErrorCode];

export interface NodeRenderErrorOptions {
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId?: string | undefined;
  readonly cause?: unknown;
}

/**
 * Sanitized failure from the Node rendering boundary.
 */
export class NodeRenderError extends Error implements StructuredRendererError {
  readonly code: NodeRenderErrorCode;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId: string | undefined;

  constructor(
    code: NodeRenderErrorCode,
    message: string,
    options: NodeRenderErrorOptions = {
      stage: "render",
      retryable: false,
    },
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "NodeRenderError";
    this.code = code;
    this.stage = options.stage;
    this.retryable = options.retryable;
    this.rendererId = options.rendererId;
  }
}

export function normalizeNodeRenderError(
  error: unknown,
  code: NodeRenderErrorCode,
  message: string,
  stage = "render",
  retryable = false,
): NodeRenderError | OperationError {
  return error instanceof NodeRenderError || error instanceof OperationError
    ? error
    : new NodeRenderError(code, message, { stage, retryable, cause: error });
}
