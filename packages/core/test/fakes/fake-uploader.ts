import type { BytesImage, SlackUploader } from "../../src/types.js";

/**
 * Shape-complete SlackUploader fake for tests.
 */
export class FakeUploader implements SlackUploader {
  readonly uploads: BytesImage[];
  readonly fileId: string;

  constructor(fileId = "F123FAKE") {
    this.uploads = [];
    this.fileId = fileId;
  }

  async upload(img: BytesImage): Promise<{ readonly fileId: string }> {
    this.uploads.push(img);
    return { fileId: this.fileId };
  }
}
