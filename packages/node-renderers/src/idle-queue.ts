/** Shared idle waiters for the render, upload, and conversion queues. */

export class IdleQueue {
  private readonly isIdle: () => boolean;
  private readonly waiters: Array<() => void>;

  constructor(isIdle: () => boolean) {
    this.isIdle = isIdle;
    this.waiters = [];
  }

  wait(): Promise<void> {
    if (this.isIdle()) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  notify(): void {
    if (!this.isIdle()) {
      return;
    }
    for (const resolve of this.waiters.splice(0)) {
      resolve();
    }
  }
}
