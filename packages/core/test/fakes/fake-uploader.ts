import type { BytesImage, OperationControl, SlackUploader } from "../../src/types.js";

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

  async upload(img: BytesImage, _control: OperationControl): Promise<{ readonly fileId: string }> {
    this.uploads.push(img);
    if (this.error !== undefined) {
      throw this.error;
    }
    return { fileId: this.fileId };
  }
}
