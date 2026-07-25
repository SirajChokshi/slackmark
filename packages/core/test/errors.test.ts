import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationShutdownError,
  isConfigurationError,
  isOperationError,
} from "../src/index.js";
import { SlackUploadError, isSlackUploadError } from "../src/slack.js";

/**
 * These assert the guards' semantics. They cannot observe the cross-bundle failure they
 * exist for — one module instance exists here — so `scripts/check-built-error-identity.mjs`
 * covers that against `dist/`.
 */
describe("error guards", () => {
  it("matches every operation error subclass", () => {
    for (const error of [
      new OperationAbortedError("render"),
      new OperationDeadlineExceededError("render"),
      new OperationShutdownError("render"),
    ]) {
      expect(isOperationError(error)).toBe(true);
      expect(isConfigurationError(error)).toBe(false);
    }
  });

  it("matches configuration and Slack upload errors", () => {
    const configuration = new ConfigurationError("bad option");
    expect(isConfigurationError(configuration)).toBe(true);
    expect(isOperationError(configuration)).toBe(false);

    const upload = new SlackUploadError("nope", { stage: "upload-bytes" });
    expect(isSlackUploadError(upload)).toBe(true);
    expect(isOperationError(upload)).toBe(false);
    expect(isConfigurationError(upload)).toBe(false);
  });

  it("rejects look-alikes, non-errors, and hostile getters", () => {
    const impostor = new Error("not ours");
    impostor.name = "OperationError";
    expect(isOperationError(impostor)).toBe(false);

    for (const value of [undefined, null, 0, "OperationError", {}, []]) {
      expect(isOperationError(value)).toBe(false);
      expect(isConfigurationError(value)).toBe(false);
      expect(isSlackUploadError(value)).toBe(false);
    }

    const hostile = {
      get [Symbol.for("slackmark.error.operation")]() {
        throw new Error("hostile getter");
      },
    };
    expect(isOperationError(hostile)).toBe(false);
  });

  it("agrees with instanceof for same-module consumers", () => {
    const error = new OperationAbortedError("render");
    expect(error instanceof OperationAbortedError).toBe(true);
    expect(isOperationError(error)).toBe(true);
  });
});
