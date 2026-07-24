import type { ReceiptCollector, UploadReceipt } from "../types.js";

export class RecordingReceiptCollector implements ReceiptCollector {
  private readonly items: UploadReceipt[];

  constructor() {
    this.items = [];
  }

  add(receipt: UploadReceipt): void {
    this.items.push(Object.freeze({ ...receipt }));
  }

  all(): ReadonlyArray<UploadReceipt> {
    return Object.freeze([...this.items]);
  }
}
