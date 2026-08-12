import { describe, expect, it } from "vitest";

import { createOperationScope, throwIfOperationEnded } from "../../src/budget/operation-scope.js";
import {
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
} from "../../src/index.js";

describe("createOperationScope.race", () => {
  it("rejects immediately when the caller signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const scope = createOperationScope({ signal: controller.signal }, "conversion");

    try {
      await expect(scope.race(Promise.resolve("ok"))).rejects.toMatchObject({
        name: "OperationAbortedError",
        stage: "conversion",
      });
    } finally {
      scope.cleanup();
    }
  });

  it("rejects an unsettled promise when the caller aborts", async () => {
    const controller = new AbortController();
    const scope = createOperationScope({ signal: controller.signal }, "conversion");
    const pending = scope.race(new Promise<string>(() => {}));
    controller.abort();

    try {
      await expect(pending).rejects.toMatchObject({
        name: "OperationAbortedError",
        stage: "conversion",
      });
    } finally {
      scope.cleanup();
    }
  });

  it("rejects with OperationDeadlineExceededError when timeoutMs elapses", async () => {
    const scope = createOperationScope({ timeoutMs: 25 }, "conversion");

    try {
      await expect(scope.race(new Promise(() => {}))).rejects.toMatchObject({
        name: "OperationDeadlineExceededError",
        stage: "conversion",
      });
    } finally {
      scope.cleanup();
    }
  });

  it("resolves when the promise settles before abort or deadline", async () => {
    const scope = createOperationScope({ timeoutMs: 1_000 }, "conversion");

    try {
      await expect(scope.race(Promise.resolve("ok"))).resolves.toBe("ok");
    } finally {
      scope.cleanup();
    }
  });

  it("rejects invalid timeoutMs at scope creation", () => {
    expect(() => createOperationScope({ timeoutMs: 0 }, "conversion")).toThrow(ConfigurationError);
    expect(() => createOperationScope({ timeoutMs: Number.NaN }, "conversion")).toThrow(
      ConfigurationError,
    );
  });
});

describe("throwIfOperationEnded", () => {
  it("still honors deadlineMs when signal is omitted", () => {
    expect(() =>
      throwIfOperationEnded({ signal: undefined, deadlineMs: 0 }, "notification"),
    ).toThrow(OperationDeadlineExceededError);
  });

  it("throws the aborted signal reason when it is an operation error", () => {
    const controller = new AbortController();
    const reason = new OperationAbortedError("render");
    controller.abort(reason);

    expect(() =>
      throwIfOperationEnded({ signal: controller.signal, deadlineMs: undefined }, "conversion"),
    ).toThrow(reason);
  });
});
