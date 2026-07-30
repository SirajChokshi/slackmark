import { describe, expect, it } from "vitest";

import { ConfigurationError, createConverter } from "../../src/index.js";
import { FakeImageRenderer } from "../fakes/fake-image-renderer.js";
import {
  DeadlineConfigurationPlainTextRenderer,
  DeadlineExpiringAdapter,
  DeadlineExpiringComplexityParser,
  DeadlineExpiringParser,
  DeadlineExpiringPlainTextRenderer,
  FutureTaskNodeParser,
  RecordingPlainTextRenderer,
  RejectingDeadlineAdapter,
} from "../support/notification-fakes.js";

describe("notification operation precedence", () => {
  it("observes expiry immediately after synchronous parser work", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const parser = new DeadlineExpiringParser(() => {
      deadlineMs = 0;
    });
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ parser, plainText: renderer });

    await expect(
      converter.convertWithContext(
        "- [ ] task",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "parse",
    });
    expect(parser.calls).toBe(1);
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("checks expiry before rendering parser-safety fallback", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const parser = new DeadlineExpiringComplexityParser(() => {
      deadlineMs = 0;
    });
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ parser, plainText: renderer });

    await expect(
      converter.convertWithContext(
        "unsafe table",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "parse",
    });
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("checks expiry before rendering semantic-discovery fallback", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const renderer = new RecordingPlainTextRenderer();
    const children = Array.from({ length: 100 }, (_value, index) => {
      if (index !== 0) {
        return { type: "text", value: "x" };
      }
      return {
        get type(): string {
          deadlineMs = 0;
          return "text";
        },
        value: "x",
      };
    });
    const converter = createConverter({
      parser: new FutureTaskNodeParser({ type: "futureBlock", children }),
      plainText: renderer,
    });

    await expect(
      converter.convertWithContext(
        "x",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "conversion",
    });
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("observes expiry after the final adapter fulfills", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const converter = createConverter({
      adapters: [
        new DeadlineExpiringAdapter(() => {
          deadlineMs = 0;
        }),
      ],
    });

    await expect(
      converter.convertWithContext(
        "final adapter",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "conversion",
    });
  });

  it("does not invoke source fallback after the final adapter rejects on expiry", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({
      adapters: [
        new RejectingDeadlineAdapter(() => {
          deadlineMs = 0;
        }),
      ],
      plainText: renderer,
    });

    await expect(
      converter.convertWithContext(
        "source",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "conversion",
    });
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it.each([
    ["normal", undefined],
    ["split", { overflow: "split" as const }],
    ["markdown", { strategy: "markdown-block" as const }],
  ])(
    "gives expiry precedence after successful %s notification rendering",
    async (_name, options) => {
      let deadlineMs = Number.POSITIVE_INFINITY;
      const renderer = new DeadlineExpiringPlainTextRenderer(() => {
        deadlineMs = 0;
      });
      const converter = createConverter({ plainText: renderer });
      const operation = deadlineContext(() => deadlineMs);

      await expect(
        options !== undefined && "overflow" in options
          ? converter.convertToMessagesWithContext("- [ ] task", options, operation)
          : converter.convertWithContext("- [ ] task", options, operation),
      ).rejects.toMatchObject({
        name: "OperationDeadlineExceededError",
        stage: "notification",
      });
      expect(renderer.renderFromBlocksCalls).toBe(1);
    },
  );

  it.each([
    ["normal", undefined],
    ["split", { overflow: "split" as const }],
    ["markdown", { strategy: "markdown-block" as const }],
  ])(
    "gives expiry precedence over %s notification configuration failure",
    async (_name, options) => {
      let deadlineMs = Number.POSITIVE_INFINITY;
      const renderer = new DeadlineConfigurationPlainTextRenderer(() => {
        deadlineMs = 0;
      });
      const converter = createConverter({ plainText: renderer });
      const operation = deadlineContext(() => deadlineMs);

      await expect(
        options !== undefined && "overflow" in options
          ? converter.convertToMessagesWithContext("- [ ] task", options, operation)
          : converter.convertWithContext("- [ ] task", options, operation),
      ).rejects.toMatchObject({
        name: "OperationDeadlineExceededError",
        stage: "notification",
      });
    },
  );

  it("gives expiry precedence over canRender configuration failure", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const renderer = new FakeImageRenderer({
      lang: "dot",
      canRenderError: new ConfigurationError("renderer configuration failed"),
      onCanRender: () => {
        deadlineMs = 0;
      },
    });
    const converter = createConverter({ renderers: [renderer] });

    await expect(
      converter.convertWithContext(
        "```dot\nx\n```",
        undefined,
        deadlineContext(() => deadlineMs),
      ),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "renderer_admission",
    });
  });
});

function deadlineContext(readDeadline: () => number): {
  readonly signal: undefined;
  readonly deadlineMs: number;
} {
  return {
    signal: undefined,
    get deadlineMs() {
      return readDeadline();
    },
  };
}
