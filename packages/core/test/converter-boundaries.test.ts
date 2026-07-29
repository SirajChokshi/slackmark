import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  convert,
  createConverter,
  type MarkdownParser,
  type NodeAdapter,
  type ParserOptions,
  type PlainTextRenderer,
} from "../src/index.js";

describe("converter runtime boundaries", () => {
  it.each([
    { capabilities: { tableBlock: "yes" } },
    { capabilities: null },
    { capabilityOverrides: null },
    { overflow: null },
    { overflow: "invalid" },
    { strategy: null },
    { strategy: "invalid" },
    { renderers: null },
    { renderers: new Set() },
    { uploader: null },
    { enableMath: "yes" },
    { enableMath: null },
    { enableFrontmatter: 1 },
    { enableFrontmatter: null },
    { mentionResolvers: null },
  ])("validates all factory defaults synchronously", (options) => {
    expect(() => createConverter(options as never)).toThrow(
      expect.objectContaining({ name: "ConfigurationError" }),
    );
  });

  it.each([
    { capabilities: { tableBlock: "yes" } },
    { capabilities: { unknown: true } },
    { capabilities: new Date() },
    { capabilityOverrides: { markdownBlock: 1 } },
    { enableMath: "yes" },
    { enableFrontmatter: 1 },
    { mentionResolvers: new Date() },
    { mentionResolvers: { unknown: () => "x" } },
    { mentionResolvers: { resolveUser: "not-a-function" } },
  ])("rejects malformed owned options", async (options) => {
    await expect(convert("# invalid", options as never)).rejects.toBeInstanceOf(ConfigurationError);
  });

  it("does not invoke hostile toJSON while reporting invalid options", async () => {
    const value = {
      toJSON(): never {
        throw new Error("toJSON escaped");
      },
    };
    const error = await captureError(convert("# invalid", { strategy: value as never }));

    expect(error).toBeInstanceOf(ConfigurationError);
    expect(String(error)).not.toContain("toJSON escaped");
  });

  it.each([
    null,
    new Date(),
    Object.create({ inherited: true }),
    { unknown: true },
    { overflow: "invalid" },
    { renderers: null },
    { uploader: null },
    { mentionResolvers: null },
    { capabilityOverrides: null },
  ])("validates original convert options before forcing overflow", async (options) => {
    await expect(convert("# invalid", options as never)).rejects.toBeInstanceOf(ConfigurationError);
  });

  it("normalizes throwing conversion option getters", async () => {
    const options = {
      get overflow(): never {
        throw new Error("overflow getter");
      },
    };
    await expect(convert("# invalid", options)).rejects.toBeInstanceOf(ConfigurationError);
  });

  it("normalizes injected parser runtime failures", async () => {
    const converter = createConverter({ parser: new ThrowingParser() });

    await expect(converter.convert("# parser")).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "parser_failed",
      stage: "parse",
    });
  });

  it("normalizes injected plain-text runtime failures", async () => {
    const converter = createConverter({
      plainText: new ThrowingPlainTextRenderer(),
    });

    await expect(converter.convert("# plain text")).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "plain_text_failed",
    });
  });

  it("validates injected collaborator shapes at construction", () => {
    expect(() =>
      createConverter({
        parser: {
          get parse(): never {
            throw new Error("getter");
          },
        } as never,
      }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(() =>
      createConverter({
        plainText: { render: () => "x" } as never,
      }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(() =>
      createConverter({
        adapters: [{ match: () => true } as never],
      }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
  });

  it("keeps emergency fallback equivalent across single-message entry points", async () => {
    const converter = createConverter({ adapters: [new ThrowingAdapter()] });
    const result = await converter.convert("# adapter");
    const operation = { signal: undefined, deadlineMs: undefined };

    expect(result.text).toContain("adapter");
    expect(result.blocks).toEqual([
      {
        type: "section",
        text: { type: "mrkdwn", text: result.text },
      },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "document", to: "section" }),
    );
    await expect(converter.convertWithContext("# adapter", undefined, operation)).resolves.toEqual(
      result,
    );
  });
});

class ThrowingParser implements MarkdownParser {
  parse(_markdown: string, _options: ParserOptions): ReturnType<MarkdownParser["parse"]> {
    return Promise.reject(new Error("raw parser failure"));
  }
}

class ThrowingPlainTextRenderer implements PlainTextRenderer {
  render(_markdown: string): string {
    throw new Error("raw plain-text failure");
  }

  renderFromBlocks(_blocks: Parameters<PlainTextRenderer["renderFromBlocks"]>[0]): string {
    throw new Error("raw plain-text failure");
  }
}

class ThrowingAdapter implements NodeAdapter {
  match(): boolean {
    throw new Error("raw adapter failure");
  }

  plan(): never {
    throw new Error("unreachable");
  }
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected failure");
}
