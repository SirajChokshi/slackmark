import { OperationError, type StructuredRendererError, type UploadReceipt } from "slackmark";

import type { NodeConverterStatus } from "./status.js";

export const NodeRenderErrorCode = {
  AssetMissing: "asset_missing",
  BrowserBinaryMissing: "browser_binary_missing",
  BrowserDisconnected: "browser_disconnected",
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

export class NodeShutdownTimeoutError extends Error {
  override readonly name: string;
  readonly code: "shutdown_timeout";
  readonly stage: "close";
  readonly retryable: true;
  readonly status: NodeConverterStatus;
  readonly receipts: ReadonlyArray<UploadReceipt>;

  constructor(status: NodeConverterStatus, receipts: ReadonlyArray<UploadReceipt>) {
    super("Node converter shutdown timed out");
    this.name = "NodeShutdownTimeoutError";
    this.code = "shutdown_timeout";
    this.stage = "close";
    this.retryable = true;
    this.status = status;
    this.receipts = Object.freeze([...receipts]);
  }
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
