import type { BrowserContext } from "puppeteer";
import { describe, expect, it } from "vitest";

import {
  ConfigurationError,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "slackmark";

import { createNodeConverter, ManagedNodeConverter } from "../src/create-node-converter.js";
import { NodeRenderErrorCode } from "../src/errors.js";
import type { RenderRuntime } from "../src/puppeteer-render-runtime.js";

describe("createNodeConverter", () => {
  it("converts plain Markdown without eager browser startup", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    try {
      const result = await converter.convert("# Hello **Slack**");
      expect(result.blocks.length).toBeGreaterThan(0);
      expect(result.text).toContain("Hello Slack");
    } finally {
      await converter.close();
    }
  });

  it("rejects conversion after close as lifecycle misuse", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    await converter.close();

    await expect(converter.convert("$$\nx^2\n$$")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
      message: "Node converter is closed",
    });
    await expect(converter.convertToMessages("# closed")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
    });
  });

  it("closes idempotently before the browser starts", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });
    const first = converter.close();
    const second = converter.close();

    expect(second).toBe(first);
    await expect(first).resolves.toBeUndefined();
  });

  it("validates Slack uploader configuration immediately", () => {
    const error = captureThrownError(() => createNodeConverter({ slackToken: "" }));

    expect(error).toBeInstanceOf(ConfigurationError);
    expect(error).toMatchObject({
      name: "ConfigurationError",
      message: "Invalid slackmark-node configuration: slackToken must not be empty",
    });
  });

  it("rejects an empty channel ID without exposing the token", () => {
    const secretToken = "xoxb-TOP_SECRET_TOKEN";
    const error = captureThrownError(() =>
      createNodeConverter({
        slackToken: secretToken,
        channelId: " ",
      }),
    );

    expect(error).toMatchObject({
      name: "ConfigurationError",
      message: "Invalid slackmark-node configuration: channelId must not be empty",
    });
    expect(String(error)).not.toContain(secretToken);
  });

  it("rejects surrounding token and channel whitespace instead of passing it to Slack", () => {
    const tokenError = captureThrownError(() => createNodeConverter({ slackToken: " xoxb-test " }));
    expect(tokenError).toMatchObject({
      name: "ConfigurationError",
      message:
        "Invalid slackmark-node configuration: slackToken must not include leading or trailing whitespace",
    });

    const channelError = captureThrownError(() =>
      createNodeConverter({
        slackToken: "xoxb-test",
        channelId: " C123 ",
      }),
    );
    expect(channelError).toMatchObject({
      name: "ConfigurationError",
      message:
        "Invalid slackmark-node configuration: channelId must not include leading or trailing whitespace",
    });
  });

  it("wraps invalid renderer limits as typed configuration errors", () => {
    const error = captureThrownError(() =>
      createNodeConverter({
        slackToken: "xoxb-test",
        render: { concurrency: 0 },
      }),
    );

    expect(error).toBeInstanceOf(ConfigurationError);
    expect(error).toMatchObject({
      name: "ConfigurationError",
      message: "Invalid slackmark-node configuration: concurrency must be a positive integer",
      cause: expect.any(RangeError),
    });
  });

  it("rejects JavaScript attempts to replace owned per-call collaborators", async () => {
    const converter = createNodeConverter({ slackToken: "xoxb-test" });

    try {
      await expect(
        // @ts-expect-error Runtime guard for untyped JavaScript callers.
        converter.convert("# unsafe override", { renderers: [] }),
      ).rejects.toMatchObject({
        name: "ConfigurationError",
        message:
          "NodeConverter owns renderers and uploader; configure custom collaborators with slackmark.createConverter()",
      });
    } finally {
      await converter.close();
    }
  });

  it("drains an in-flight conversion before closing its runtime", async () => {
    const parser = new BlockingParser();
    const runtime = new RecordingRuntime();
    const converter = new ManagedNodeConverter(createConverter({ parser }), runtime);
    const conversion = converter.convert("in flight");
    await parser.started;

    let closeSettled = false;
    const firstClose = converter.close();
    const secondClose = converter.close();
    void firstClose.then(() => {
      closeSettled = true;
      return undefined;
    });
    await Promise.resolve();

    expect(secondClose).toBe(firstClose);
    expect(closeSettled).toBe(false);
    expect(runtime.closeCalls).toBe(0);
    await expect(converter.convert("# too late")).rejects.toMatchObject({
      code: NodeRenderErrorCode.Closed,
    });

    parser.release();
    await expect(conversion).resolves.toMatchObject({ text: "in flight" });
    await expect(firstClose).resolves.toBeUndefined();
    expect(closeSettled).toBe(true);
    expect(runtime.closeCalls).toBe(1);
  });
});

class RecordingRuntime implements RenderRuntime {
  closeCalls: number;

  constructor() {
    this.closeCalls = 0;
  }

  run<T>(_job: (context: BrowserContext) => Promise<T>): Promise<T> {
    return Promise.reject(new Error("Unexpected render"));
  }

  close(): Promise<void> {
    this.closeCalls += 1;
    return Promise.resolve();
  }
}

class BlockingParser implements MarkdownParser {
  readonly started: Promise<void>;
  private readonly releasePromise: Promise<void>;
  private readonly signalStarted: () => void;
  private readonly signalReleased: () => void;

  constructor() {
    const started = deferred();
    const released = deferred();
    this.started = started.promise;
    this.releasePromise = released.promise;
    this.signalStarted = started.resolve;
    this.signalReleased = released.resolve;
  }

  async parse(
    markdown: string,
    _options: ParserOptions,
  ): Promise<Awaited<ReturnType<MarkdownParser["parse"]>>> {
    this.signalStarted();
    await this.releasePromise;
    return {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [{ type: "text", value: markdown }],
        },
      ],
    };
  }

  release(): void {
    this.signalReleased();
  }
}

function deferred(): {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
} {
  let resolvePromise: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return {
    promise,
    resolve: (): void => {
      resolvePromise?.();
    },
  };
}

function captureThrownError(operation: () => unknown): unknown {
  try {
    operation();
  } catch (error) {
    return error;
  }
  throw new Error("Expected operation to throw");
}
