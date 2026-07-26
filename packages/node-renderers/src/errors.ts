import {
  isOperationError,
  type OperationError,
  type StructuredRendererError,
  type UploadReceipt,
} from "slackmark";

import type { NodeConverterStatus } from "./status.js";

/**
 * Registry-keyed marker, not a module-local symbol.
 *
 * Each published entry (`slackmark-node`, `slackmark-node/renderers`,
 * `slackmark-node/puppeteer`) is bundled without code splitting, so every entry carries
 * its own copy of {@link NodeRenderError} and `instanceof` is false for an error that
 * crosses an entry boundary. A renderer always crosses one: the renderers live in
 * `/renderers` and the runtime that throws at them lives in `/puppeteer`. `Symbol.for`
 * keys are shared by every copy, which is what makes {@link isNodeRenderError} reliable.
 */
const NODE_RENDER_ERROR_BRAND = Symbol.for("slackmark.error.nodeRender");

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

export const NodeRenderStage = {
  Admission: "admission",
  AssetLoad: "asset_load",
  Browser: "browser",
  BrowserCleanup: "browser_cleanup",
  BrowserClose: "browser_close",
  BrowserLaunch: "browser_launch",
  ContextCleanup: "context_cleanup",
  ContextCreate: "context_create",
  Layout: "layout",
  OutputValidation: "output_validation",
  Render: "render",
  SourceValidation: "source_validation",
} as const;

export type NodeRenderStage = (typeof NodeRenderStage)[keyof typeof NodeRenderStage];

export interface NodeRenderErrorOptions {
  readonly stage: NodeRenderStage;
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
  readonly settledReceipts: Promise<ReadonlyArray<UploadReceipt>>;

  constructor(
    status: NodeConverterStatus,
    receipts: ReadonlyArray<UploadReceipt>,
    settledReceipts: Promise<ReadonlyArray<UploadReceipt>>,
  ) {
    super("Node converter shutdown timed out");
    this.name = "NodeShutdownTimeoutError";
    this.code = "shutdown_timeout";
    this.stage = "close";
    this.retryable = true;
    this.status = status;
    this.receipts = Object.freeze([...receipts]);
    this.settledReceipts = settledReceipts;
  }
}

/**
 * Sanitized failure from the Node rendering boundary.
 */
export class NodeRenderError extends Error implements StructuredRendererError {
  static {
    Object.defineProperty(this.prototype, NODE_RENDER_ERROR_BRAND, {
      configurable: false,
      enumerable: false,
      value: true,
      writable: false,
    });
  }

  readonly code: NodeRenderErrorCode;
  readonly stage: NodeRenderStage;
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

/**
 * Identifies a {@link NodeRenderError} from any entry of this package.
 *
 * Use this instead of `instanceof`: a renderer imported from `slackmark-node/renderers`
 * observes errors thrown by a runtime imported from `slackmark-node/puppeteer`, and the
 * two entries carry separate copies of the class.
 */
export function isNodeRenderError(value: unknown): value is NodeRenderError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  try {
    return Reflect.get(value, NODE_RENDER_ERROR_BRAND) === true;
  } catch {
    // A hostile getter must not escape the guard.
    return false;
  }
}

export function normalizeNodeRenderError(
  error: unknown,
  code: NodeRenderErrorCode,
  message: string,
  stage: NodeRenderStage = NodeRenderStage.Render,
  retryable = false,
): NodeRenderError | OperationError {
  return isNodeRenderError(error) || isOperationError(error)
    ? error
    : new NodeRenderError(code, message, { stage, retryable, cause: error });
}
