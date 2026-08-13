import { describe, expect, it } from "vitest";
import { extractCodePlainText, writeClipboardText } from "../src/components/code-block-copy.js";

describe("extractCodePlainText", () => {
  it("returns the nested code textContent exactly, including newlines", () => {
    const source = "const x = 1;\nconst y = 2;\n";
    const pre = {
      querySelector: (selector: string) => (selector === "code" ? { textContent: source } : null),
    };
    expect(extractCodePlainText(pre)).toBe(source);
  });

  it("returns empty string when no code element is present", () => {
    const pre = { querySelector: () => null };
    expect(extractCodePlainText(pre)).toBe("");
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
