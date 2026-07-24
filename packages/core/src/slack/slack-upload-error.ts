import { RetrySafety, UploadPhase, UploadProcessing, type UploadReceipt } from "../types.js";

export const SlackUploadStage = {
  Admission: "admission",
  GetUploadUrl: "get-upload-url",
  UploadBytes: "upload-bytes",
  CompleteUpload: "complete-upload",
  FileInfo: "file-info",
  ProcessingTimeout: "processing-timeout",
} as const;

export type SlackUploadStage = (typeof SlackUploadStage)[keyof typeof SlackUploadStage];

export interface SlackUploadErrorDetails {
  readonly stage: SlackUploadStage;
  readonly status?: number | undefined;
  readonly code?: string | undefined;
  readonly retryable?: boolean | undefined;
  readonly retryAfterMs?: number | undefined;
  readonly receipt?: UploadReceipt | undefined;
  readonly cause?: unknown;
}

/**
 * Integration error from one explicit stage of Slack's external-upload flow.
 */
export class SlackUploadError extends Error {
  override readonly name: string;
  readonly stage: SlackUploadStage;
  readonly status: number | undefined;
  readonly code: string | undefined;
  readonly retryable: boolean;
  readonly retryAfterMs: number | undefined;
  readonly receipt: UploadReceipt;
  readonly receipts: ReadonlyArray<UploadReceipt>;
  readonly settledReceipts: Promise<ReadonlyArray<UploadReceipt>>;

  constructor(message: string, details: SlackUploadErrorDetails) {
    super(message, details.cause !== undefined ? { cause: details.cause } : undefined);
    this.name = "SlackUploadError";
    this.stage = details.stage;
    this.status = details.status;
    this.code = details.code;
    this.retryable = details.retryable ?? isRetryable(details.status, details.code);
    this.retryAfterMs = details.retryAfterMs;
    this.receipt = Object.freeze(
      details.receipt ?? {
        kind: "upload",
        provider: "slack",
        phase: UploadPhase.Requested,
        fileId: undefined,
        shared: false,
        processing: UploadProcessing.NotRequested,
        status: details.status,
        retryAfterMs: details.retryAfterMs,
        providerCode: details.code,
        retrySafety: RetrySafety.Safe,
      },
    );
    this.receipts = Object.freeze([this.receipt]);
    this.settledReceipts = Promise.resolve(this.receipts);
  }
}

function isRetryable(status: number | undefined, code: string | undefined): boolean {
  return (
    status === 429 ||
    (status !== undefined && status >= 500) ||
    code === "fetch_failed" ||
    code === "request_timeout" ||
    code === "processing_timeout"
  );
}
