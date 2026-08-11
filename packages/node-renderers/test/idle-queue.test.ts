import { describe, expect, it } from "vitest";

import { IdleQueue } from "../src/idle-queue.js";

describe("IdleQueue", () => {
  it("resolves immediately when the predicate is already idle", async () => {
    const queue = new IdleQueue(() => true);
    await expect(queue.wait()).resolves.toBeUndefined();
  });

  it("wakes waiters from the same predicate used for wait", async () => {
    let idle = false;
    let settled = false;
    const queue = new IdleQueue(() => idle);
    const waiting = queue.wait().then(() => {
      settled = true;
      return undefined;
    });
    queue.notify();
    await Promise.resolve();
    expect(settled).toBe(false);
    idle = true;
    queue.notify();
    await waiting;
    expect(settled).toBe(true);
  });
});
