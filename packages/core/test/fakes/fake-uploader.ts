import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
} from "../../src/types.js";

export interface FakeUploaderOptions {
  readonly fileId?: string;
  readonly receipt?: UploadReceipt;
  readonly error?: unknown;
  readonly resultPromise?: Promise<FakeUploadResult>;
}

export type FakeUploadResult = Awaited<ReturnType<SlackUploader["upload"]>>;

/**
 * Shape-complete SlackUploader fake for tests.
 */
export class FakeUploader implements SlackUploader {
  readonly uploads: BytesImage[];
  readonly fileId: string;
  readonly receipt: UploadReceipt;
  readonly error: unknown;
  readonly resultPromise: Promise<FakeUploadResult> | undefined;

  constructor(options: FakeUploaderOptions = {}) {
    this.uploads = [];
    this.fileId = options.fileId ?? "F123FAKE";
    this.receipt = options.receipt ?? {
      kind: "upload",
      provider: "fake",
      phase: UploadPhase.Completed,
      fileId: this.fileId,
      shared: false,
      processing: UploadProcessing.NotRequested,
      retrySafety: RetrySafety.Never,
    };
    this.error = options.error;
    this.resultPromise = options.resultPromise;
  }

  async upload(img: BytesImage, _context: OperationContext): Promise<FakeUploadResult> {
    this.uploads.push(img);
    if (this.error !== undefined) {
      throw this.error;
    }
    if (this.resultPromise !== undefined) {
      return this.resultPromise;
    }
    return { fileId: this.fileId, receipt: this.receipt };
  }
}
