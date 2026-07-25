import type { ReceiptCollector, UploadReceipt } from "../types.js";

export class RecordingReceiptCollector implements ReceiptCollector {
  private readonly items: UploadReceipt[];
  private readonly settledPromise: Promise<ReadonlyArray<UploadReceipt>>;
  private readonly resolveSettled: (receipts: ReadonlyArray<UploadReceipt>) => void;
  private isSettled: boolean;

  constructor() {
    this.items = [];
    let resolvePromise: ((receipts: ReadonlyArray<UploadReceipt>) => void) | undefined;
    this.settledPromise = new Promise((resolve) => {
      resolvePromise = resolve;
    });
    this.resolveSettled = (receipts): void => {
      resolvePromise?.(receipts);
    };
    this.isSettled = false;
  }

  add(receipt: UploadReceipt): void {
    this.items.push(Object.freeze({ ...receipt }));
  }

  all(): ReadonlyArray<UploadReceipt> {
    return Object.freeze([...this.items]);
  }

  settle(): void {
    if (this.isSettled) {
      return;
    }
    this.isSettled = true;
    this.resolveSettled(this.all());
  }

  settled(): Promise<ReadonlyArray<UploadReceipt>> {
    return this.settledPromise;
  }
}
