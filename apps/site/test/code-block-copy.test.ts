import { describe, expect, it } from "vitest";
import {
  COPY_FEEDBACK_MS,
  copyButtonLabel,
  extractCodePlainText,
  writeClipboardText,
} from "../src/components/code-block-copy.js";

describe("extractCodePlainText", () => {
  it("returns the nested code textContent exactly, including newlines", () => {
    const source = "const x = 1;\nconst y = 2;\n";
    const pre = {
      querySelector: (selector: string) =>
        selector === "code" ? { textContent: source } : null,
    };
    expect(extractCodePlainText(pre)).toBe(source);
  });

  it("does not invent a trailing newline when the rendered source has none", () => {
    const source = "pnpm add slackmark";
    const pre = {
      querySelector: (selector: string) =>
        selector === "code" ? { textContent: source } : null,
    };
    expect(extractCodePlainText(pre)).toBe(source);
  });

  it("returns empty string when no code element is present", () => {
    const pre = { querySelector: () => null };
    expect(extractCodePlainText(pre)).toBe("");
  });
});

describe("copyButtonLabel", () => {
  it("maps feedback states to accessible labels", () => {
    expect(copyButtonLabel("idle")).toBe("Copy code");
    expect(copyButtonLabel("copied")).toBe("Copied");
    expect(copyButtonLabel("failed")).toBe("Copy failed");
  });
});

describe("writeClipboardText", () => {
  it("returns true when the writer succeeds", async () => {
    const writes: string[] = [];
    const ok = await writeClipboardText("hello\nworld", async (text) => {
      writes.push(text);
    });
    expect(ok).toBe(true);
    expect(writes).toEqual(["hello\nworld"]);
  });

  it("returns false when the writer rejects and no DOM fallback is available", async () => {
    const ok = await writeClipboardText("secret", async () => {
      throw new Error("denied");
    });
    expect(ok).toBe(false);
  });
});

describe("COPY_FEEDBACK_MS", () => {
  it("stays in the 1.5–2s success-reset window", () => {
    expect(COPY_FEEDBACK_MS).toBeGreaterThanOrEqual(1500);
    expect(COPY_FEEDBACK_MS).toBeLessThanOrEqual(2000);
  });
});
