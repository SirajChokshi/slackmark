import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  OperationDeadlineExceededError,
  convert,
  createConverter,
  type MarkdownParser,
  type NodeAdapter,
  type ParserOptions,
  type PlainTextRenderer,
} from "../src/index.js";
import { OperationThrowingPlainTextRenderer } from "./support/notification-fakes.js";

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
    const converter = createConverter();
    const operation = { signal: undefined, deadlineMs: undefined };
    await expect(convert("# invalid", options as never)).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.convertWithContext("# invalid", options as never, operation),
    ).rejects.toBeInstanceOf(ConfigurationError);
  });

  it("normalizes throwing conversion option getters", async () => {
    const converter = createConverter();
    const operation = { signal: undefined, deadlineMs: undefined };
    const convertOptions = {
      get overflow(): never {
        throw new Error("overflow getter");
      },
    };
    const contextOptions = {
      get overflow(): never {
        throw new Error("overflow getter");
      },
    };
    await expect(convert("# invalid", convertOptions)).rejects.toBeInstanceOf(ConfigurationError);
    await expect(
      converter.convertWithContext("# invalid", contextOptions, operation),
    ).rejects.toBeInstanceOf(ConfigurationError);
  });

  it("classifies throwing signal getters as invalid_operation_options on convert()", async () => {
    await expect(
      convert("# invalid", {
        get signal(): never {
          throw new Error("signal getter");
        },
      }),
    ).rejects.toMatchObject({
      name: "ConfigurationError",
      code: "invalid_operation_options",
    });
  });

  it("materializes convert options once before forcing overflow=degrade", async () => {
    const converter = createConverter();
    const operation = { signal: undefined, deadlineMs: undefined };

    const convertResult = await convert("# once", countingOverflowOptions());
    expect(convertResult.blocks.length).toBeGreaterThan(0);

    await expect(
      converter.convertWithContext("# once", countingOverflowOptions(), operation),
    ).resolves.toMatchObject({ blocks: expect.any(Array) });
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

  it.each([
    ["block notification", undefined],
    ["emergency source fallback", new ThrowingAdapter()],
  ])("preserves typed operation errors from custom plain-text %s", async (_name, adapter) => {
    const operationError = new OperationDeadlineExceededError("notification");
    const converter = createConverter({
      ...(adapter === undefined ? {} : { adapters: [adapter] }),
      plainText: new OperationThrowingPlainTextRenderer(operationError),
    });

    await expect(converter.convert("- [ ] task")).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
      stage: "notification",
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

  it("escapes Slack control syntax in markdown-disabled section fallback", async () => {
    const converter = createConverter({
      adapters: [new ThrowingAdapter()],
      plainText: new EchoPlainTextRenderer(),
    });

    const result = await converter.convert("<@U012AB3CD> & <#C123ABC456>");

    expect(result.text).toBe("<@U012AB3CD> & <#C123ABC456>");
    expect(result.blocks).toEqual([
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "&lt;@U012AB3CD&gt; &amp; &lt;#C123ABC456&gt;",
        },
      },
    ]);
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

class EchoPlainTextRenderer implements PlainTextRenderer {
  render(markdown: string): string {
    return markdown;
  }

  renderFromBlocks(_blocks: Parameters<PlainTextRenderer["renderFromBlocks"]>[0]): string {
    return "unused";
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

function countingOverflowOptions(): { readonly overflow: "split" } {
  let reads = 0;
  return {
    get overflow(): "split" {
      reads += 1;
      if (reads > 1) {
        throw new Error("overflow re-read");
      }
      return "split";
    },
  };
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected failure");
}
