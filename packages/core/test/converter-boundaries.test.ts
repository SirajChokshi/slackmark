import { describe, expect, it } from "vitest";

import { MESSAGE_TEXT_SAFETY_MAX_CHARS, SECTION_TEXT_MAX_CHARS } from "../src/constants.js";
import {
  ConfigurationError,
  OperationDeadlineExceededError,
  convert,
  createConverter,
  RemarkMarkdownParser,
  type ConversionResult,
  type MarkdownParser,
  type NodeAdapter,
  type ParserOptions,
  type PlainTextRenderer,
  validateBlocks,
} from "../src/index.js";
import { FakeImageRenderer } from "./fakes/fake-image-renderer.js";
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

  it.each([
    { options: { unknown: true }, message: "Unknown Converter options key: unknown" },
    { options: { signal: undefined }, message: "Unknown Converter options key: signal" },
    { options: { timeoutMs: 1 }, message: "Unknown Converter options key: timeoutMs" },
    { options: new Date(), message: "Converter options must be a plain object" },
    {
      options: Object.create({ inherited: true }) as object,
      message: "Converter options must be a plain object",
    },
  ])("rejects unknown and non-plain factory options", ({ options, message }) => {
    expect(() => createConverter(options as never)).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_options",
        message,
      }),
    );
  });

  it("wraps throwing factory convert-option getters", () => {
    expect(() =>
      createConverter({
        get overflow(): never {
          throw new Error("overflow getter");
        },
      }),
    ).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_options",
        message: "Converter options could not be read",
      }),
    );
  });

  it("snapshots factory option getters once before bake and convert", async () => {
    let enableMathReads = 0;
    let parserReads = 0;
    const parser: MarkdownParser = {
      parse(markdown: string, options: ParserOptions): ReturnType<MarkdownParser["parse"]> {
        return new RemarkMarkdownParser().parse(markdown, options);
      },
    };
    const converter = createConverter({
      get enableMath(): boolean {
        enableMathReads += 1;
        if (enableMathReads > 1) {
          throw new Error("enableMath re-read");
        }
        return true;
      },
      get parser(): MarkdownParser {
        parserReads += 1;
        if (parserReads > 1) {
          throw new Error("parser re-read");
        }
        return parser;
      },
    });
    expect(enableMathReads).toBe(1);
    expect(parserReads).toBe(1);

    const result = await converter.convert("# hello");
    validateBlocks(result.blocks);
    expect(result.blocks.length).toBeGreaterThan(0);
    expect(enableMathReads).toBe(1);
    expect(parserReads).toBe(1);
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

  it("clamps emergency notification text to the 40k safety limit", async () => {
    const raw = "x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 10);
    const converter = createConverter({ adapters: [new ThrowingAdapter()] });

    const result = await converter.convert(raw);

    expect(result.text).toBe("x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS));
    expect(notificationClampDegradations(result)).toEqual([
      expect.objectContaining({
        nodeType: "message",
        reason: "Notification text truncated to 40k safety limit",
        path: "root",
      }),
    ]);
  });

  it("does not pre-clamp markdown-block section fallback to 40k", async () => {
    const result = await convert("x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 10), {
      strategy: "markdown-block",
      capabilities: "conservative",
    });

    expect(result.text.length).toBeLessThanOrEqual(SECTION_TEXT_MAX_CHARS);
    expect(notificationClampDegradations(result)).toEqual([]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        reason: "Section text truncated to 3000-char limit",
      }),
    );
  });

  it("clamps custom markdown-block notification text once", async () => {
    const raw = "x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS + 10);
    const converter = createConverter({
      plainText: new FixedPlainTextRenderer(raw),
    });

    const result = await converter.convert("# md", {
      strategy: "markdown-block",
      capabilities: "conservative",
    });

    expect(result.text).toBe("x".repeat(MESSAGE_TEXT_SAFETY_MAX_CHARS));
    expect(notificationClampDegradations(result)).toEqual([
      expect.objectContaining({
        nodeType: "message",
        reason: "Notification text truncated to 40k safety limit",
        path: "assemble",
      }),
    ]);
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

describe("factory config bake and replace", () => {
  const TABLE_MD = `| a | b |
| - | - |
| 1 | 2 |`;

  it("bakes factory capability overrides and does not re-apply them under a new preset", async () => {
    const converter = createConverter({
      parser: new RemarkMarkdownParser(),
      capabilityOverrides: { tableBlock: false },
    });

    const baked = await converter.convert(TABLE_MD);
    validateBlocks(baked.blocks);
    expect(baked.blocks.some((block) => block.type === "table")).toBe(false);

    const stacked = await converter.convert(TABLE_MD, {
      capabilityOverrides: { headerLevel: false },
    });
    validateBlocks(stacked.blocks);
    expect(stacked.blocks.some((block) => block.type === "table")).toBe(false);

    const replaced = await converter.convert(TABLE_MD, { capabilities: "latest" });
    validateBlocks(replaced.blocks);
    expect(replaced.blocks.some((block) => block.type === "table")).toBe(true);
  });

  it("keeps factory renderers until a per-call renderers key replaces them", async () => {
    const factoryRenderer = new FakeImageRenderer({
      id: "factory",
      lang: "dot",
      result: {
        kind: "url",
        imageUrl: "https://example.com/factory.png",
        altText: "factory",
      },
    });
    const callRenderer = new FakeImageRenderer({
      id: "call",
      lang: "dot",
      result: {
        kind: "url",
        imageUrl: "https://example.com/call.png",
        altText: "call",
      },
    });
    const converter = createConverter({ renderers: [factoryRenderer] });
    const fence = "```dot\ndigraph { a -> b }\n```";

    const kept = await converter.convert(fence);
    validateBlocks(kept.blocks);
    expect(urlImageUrls(kept)).toEqual(["https://example.com/factory.png"]);
    expect(factoryRenderer.calls).toHaveLength(1);
    expect(callRenderer.calls).toHaveLength(0);

    const replaced = await converter.convert(fence, { renderers: [callRenderer] });
    validateBlocks(replaced.blocks);
    expect(urlImageUrls(replaced)).toEqual(["https://example.com/call.png"]);
    expect(factoryRenderer.calls).toHaveLength(1);
    expect(callRenderer.calls).toHaveLength(1);

    const cleared = await converter.convert(fence, { renderers: undefined });
    validateBlocks(cleared.blocks);
    expect(urlImageUrls(cleared)).toEqual([]);
    expect(cleared.blocks.some((block) => block.type === "image")).toBe(false);
    expect(factoryRenderer.calls).toHaveLength(1);
    expect(callRenderer.calls).toHaveLength(1);
  });

  it("keeps factory mention resolvers until a per-call mentionResolvers key replaces them", async () => {
    const converter = createConverter({
      mentionResolvers: {
        resolveUser: (handle) => (handle === "alice" ? "UFACTORY" : undefined),
      },
    });

    const kept = await converter.convert("Hi @alice");
    validateBlocks(kept.blocks);
    expect(richTextUserIds(kept)).toEqual(["UFACTORY"]);

    const replaced = await converter.convert("Hi @alice", {
      mentionResolvers: {
        resolveUser: (handle) => (handle === "alice" ? "UCALL" : undefined),
      },
    });
    validateBlocks(replaced.blocks);
    expect(richTextUserIds(replaced)).toEqual(["UCALL"]);

    const cleared = await converter.convert("Hi @alice", { mentionResolvers: undefined });
    validateBlocks(cleared.blocks);
    expect(richTextUserIds(cleared)).toEqual([]);
    expect(JSON.stringify(cleared.blocks)).toContain("@alice");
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

class FixedPlainTextRenderer implements PlainTextRenderer {
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  render(_markdown: string): string {
    return this.text;
  }

  renderFromBlocks(_blocks: Parameters<PlainTextRenderer["renderFromBlocks"]>[0]): string {
    return this.text;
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

function notificationClampDegradations(result: ConversionResult): ConversionResult["degradations"] {
  return result.degradations.filter((d) => d.reason.includes("40k safety limit"));
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected failure");
}

function urlImageUrls(result: ConversionResult): string[] {
  const urls: string[] = [];
  for (const block of result.blocks) {
    if (block.type === "image" && block.image_url !== undefined) {
      urls.push(block.image_url);
    }
  }
  return urls;
}

function richTextUserIds(result: ConversionResult): string[] {
  const ids: string[] = [];
  for (const block of result.blocks) {
    if (block.type !== "rich_text") {
      continue;
    }
    for (const section of block.elements) {
      if (section.type !== "rich_text_section") {
        continue;
      }
      for (const element of section.elements) {
        if (element.type === "user") {
          ids.push(element.user_id);
        }
      }
    }
  }
  return ids;
}
