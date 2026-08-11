import { describe, expect, it } from "vitest";

import { clampNotificationText } from "../../src/assemble/message-assembler.js";
import { RecordingDegradationCollector } from "../../src/budget/recording-degradation-collector.js";
import { MESSAGE_TEXT_SAFETY_MAX_CHARS } from "../../src/constants.js";
import { convert } from "../../src/index.js";

describe("clampNotificationText", () => {
  it("returns raw text under the 40k safety limit", () => {
    const degradations = new RecordingDegradationCollector();
    expect(clampNotificationText("hello", degradations, "root")).toBe("hello");
    expect(degradations.all()).toEqual([]);
  });

  it("truncates and records a degradation over the 40k safety limit", () => {
    const degradations = new RecordingDegradationCollector();
    const raw = "x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 8);
    const text = clampNotificationText(raw, degradations, "assemble");
    expect(text).toBe("x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS));
    expect(degradations.all()).toEqual([
      {
        nodeType: "message",
        from: `${String(raw.length)} text chars`,
        to: `${String(text.length)} text chars`,
        reason: "Notification text truncated to 40k safety limit",
        path: "assemble",
      },
    ]);
  });

  it("assembler convert path clamps notification text to the 40k safety limit", async () => {
    const result = await convert("x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 1));
    expect(result.text.length).toBeLessThanOrEqual(MESSAGE_TEXT_SAFETY_MAX_CHARS);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "message",
        reason: "Notification text truncated to 40k safety limit",
      }),
    );
  });
});
