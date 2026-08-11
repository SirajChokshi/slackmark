/** Idle waiters for the render, upload, and conversion queues. */

export function waitForIdle(idle: boolean, waiters: Array<() => void>): Promise<void> {
  if (idle) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    waiters.push(resolve);
  });
}

export function notifyIdle(idle: boolean, waiters: Array<() => void>): void {
  if (!idle) {
    return;
  }
  for (const resolve of waiters.splice(0)) {
    resolve();
  }
}

export function validateNonNegativeInteger(
  value: number,
  name: string,
  createError: (message: string) => Error,
): void {
  if (!Number.isInteger(value) || value < 0) {
    throw createError(`${name} must be a non-negative integer`);
  }
}
