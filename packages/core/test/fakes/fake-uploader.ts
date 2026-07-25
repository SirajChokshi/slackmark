import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
} from "../../src/types.js";

/**
 * Shape-complete SlackUploader fake for tests.
 */
export class FakeUploader implements SlackUploader {
  readonly uploads: BytesImage[];
  readonly fileId: string;
  readonly error: Error | undefined;

  constructor(fileId = "F123FAKE", error?: Error) {
    this.uploads = [];
    this.fileId = fileId;
    this.error = error;
  }

  async upload(
    img: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.uploads.push(img);
    if (this.error !== undefined) {
      throw this.error;
    }
    return {
      fileId: this.fileId,
      receipt: {
        kind: "upload",
        provider: "fake",
        phase: UploadPhase.Completed,
        fileId: this.fileId,
        shared: false,
        processing: UploadProcessing.NotRequested,
        retrySafety: RetrySafety.Never,
      },
    };
  }
}
