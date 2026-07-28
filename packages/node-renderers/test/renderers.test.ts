import { describe, expect, it } from "vitest";

import type { OperationContext, RenderRequest } from "slackmark";

import {
  isNodeRenderError,
  NodeRenderError,
  NodeRenderErrorCode,
  NodeRenderStage,
} from "../src/errors.js";
import { assertPngLimits, deterministicPngFilename } from "../src/image-output.js";
import type { KatexAssetLoader } from "../src/katex-assets.js";
import { KatexRenderer } from "../src/katex-renderer.js";
import { LocalKatexAssetLoader } from "../src/katex-assets.js";
import type { MermaidAssetLoader } from "../src/mermaid-assets.js";
import { MermaidRenderer } from "../src/mermaid-renderer.js";
import type {
  PuppeteerRenderJob,
  RenderRuntime,
  WorkQueueStatus,
} from "../src/puppeteer-render-runtime.js";

const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

describe("MermaidRenderer", () => {
  it("accepts only normalized Mermaid requests without starting the runtime", async () => {
    const runtime = new RejectingRuntime();
    const renderer = new MermaidRenderer({ runtime, assets: new FakeMermaidAssets() });

    expect(renderer.output).toBe("bytes");
    expect(renderer.canRender(request(" MERMAID ", "flowchart LR"))).toBe(true);
    expect(renderer.canRender(request("dot", "digraph {}"))).toBe(false);
    await expect(renderer.render(request("dot", "digraph {}"), CONTEXT)).resolves.toBeNull();
    expect(runtime.calls).toBe(0);
  });

  it("rejects oversized source before starting Chromium", async () => {
    const runtime = new RejectingRuntime();
    const renderer = new MermaidRenderer({
      runtime,
      assets: new FakeMermaidAssets(),
      maxSourceChars: 4,
    });

    await expect(renderer.render(request("mermaid", "12345"), CONTEXT)).rejects.toMatchObject({
      name: "NodeRenderError",
      code: NodeRenderErrorCode.SourceLimit,
    });
    expect(runtime.calls).toBe(0);
  });

  it("validates resource limits at construction", () => {
    const runtime = new RejectingRuntime();
    expect(
      () =>
        new MermaidRenderer({
          runtime,
          assets: new FakeMermaidAssets(),
          maxOutputBytes: 0,
        }),
    ).toThrow("maxOutputBytes must be a positive integer");
    expect(
      () =>
        new MermaidRenderer({
          runtime,
          assets: new FakeMermaidAssets(),
          unknown: true,
        } as never),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(() => new MermaidRenderer(new Date() as never)).toThrow(
      expect.objectContaining({ name: "ConfigurationError" }),
    );
    expect(
      () =>
        new MermaidRenderer({
          runtime: {} as never,
          assets: new FakeMermaidAssets(),
        }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
  });

  it("does not expose Mermaid source through a render failure cause", async () => {
    const secretSource = "flowchart LR\nsecret[TOP_SECRET_SOURCE]";
    const runtime = new RejectingRuntime(
      new NodeRenderError(NodeRenderErrorCode.RenderFailed, "Browser rendering failed", {
        stage: "render",
        retryable: false,
        cause: new Error(`Mermaid rejected ${secretSource}`),
      }),
    );
    const renderer = new MermaidRenderer({ runtime, assets: new FakeMermaidAssets() });

    const error = await captureError(renderer.render(request("mermaid", secretSource), CONTEXT));

    expect(error).toMatchObject({
      code: NodeRenderErrorCode.RenderFailed,
      message: "Mermaid rendering failed",
    });
    expect(error).toBeInstanceOf(Error);
    if (error instanceof Error) {
      expect(error.cause).toBeUndefined();
    }
    expect(String(error)).not.toContain(secretSource);
  });

  it("keeps Mermaid render failures renderer-specific after runtime sanitization", async () => {
    const runtimeError = new NodeRenderError(
      NodeRenderErrorCode.RenderFailed,
      "Sanitized runtime failure",
    );
    const renderer = new MermaidRenderer({
      runtime: new RejectingRuntime(runtimeError),
      assets: new FakeMermaidAssets(),
    });

    const error = await captureError(renderer.render(request("mermaid", "flowchart LR"), CONTEXT));

    expect(error).not.toBe(runtimeError);
    expect(error).toMatchObject({
      code: NodeRenderErrorCode.RenderFailed,
      message: "Mermaid rendering failed",
      stage: NodeRenderStage.Render,
      retryable: false,
    });
  });

  it("surfaces Chromium launch failures as runtime renderer errors", async () => {
    const browserError = new NodeRenderError(
      NodeRenderErrorCode.BrowserBinaryMissing,
      "Chromium executable is unavailable",
      { stage: "browser_launch", retryable: false, cause: new Error("spawn ENOENT") },
    );
    const renderer = new MermaidRenderer({
      runtime: new RejectingRuntime(browserError),
      assets: new FakeMermaidAssets(),
    });

    const error = await captureError(renderer.render(request("mermaid", "flowchart LR"), CONTEXT));

    expect(error).toBeInstanceOf(NodeRenderError);
    expect(error).toMatchObject({
      message: "Chromium executable is unavailable",
    });
    expect(error).toBe(browserError);
  });
});

describe("KatexRenderer", () => {
  it("accepts display-math aliases without starting the runtime", async () => {
    const runtime = new RejectingRuntime();
    const renderer = new KatexRenderer({
      runtime,
      assets: new FakeKatexAssets(),
    });

    expect(renderer.output).toBe("bytes");
    for (const language of ["katex", "latex", "math", "tex", " TEX "]) {
      expect(renderer.canRender(request(language, "x"))).toBe(true);
    }
    await expect(renderer.render(request("mermaid", "x"), CONTEXT)).resolves.toBeNull();
    expect(runtime.calls).toBe(0);
  });

  it("rejects oversized source before KaTeX or Chromium work", async () => {
    const runtime = new RejectingRuntime();
    const renderer = new KatexRenderer({
      runtime,
      assets: new FakeKatexAssets(),
      maxSourceChars: 3,
    });

    await expect(renderer.render(request("math", "1234"), CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.SourceLimit,
    });
    expect(runtime.calls).toBe(0);
  });

  it("validates owned options and collaborators at construction", () => {
    expect(
      () =>
        new KatexRenderer({
          runtime: new RejectingRuntime(),
          assets: new FakeKatexAssets(),
          backgroundColor: 42 as never,
        }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(
      () =>
        new KatexRenderer({
          runtime: new RejectingRuntime(),
          assets: {} as never,
        }),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
    expect(
      () =>
        new KatexRenderer({
          runtime: new RejectingRuntime(),
          assets: new FakeKatexAssets(),
          unknown: true,
        } as never),
    ).toThrow(expect.objectContaining({ name: "ConfigurationError" }));
  });

  it("surfaces Chromium launch failures for math as runtime renderer errors", async () => {
    const browserError = new NodeRenderError(
      NodeRenderErrorCode.BrowserBinaryMissing,
      "Chromium executable is unavailable",
      { stage: "browser_launch", retryable: false, cause: new Error("spawn ENOENT") },
    );
    const renderer = new KatexRenderer({
      runtime: new RejectingRuntime(browserError),
      assets: new FakeKatexAssets(),
    });

    const error = await captureError(renderer.render(request("math", "x^2"), CONTEXT));

    expect(error).toBeInstanceOf(NodeRenderError);
    expect(error).toMatchObject({
      message: "Chromium executable is unavailable",
    });
    expect(error).toBe(browserError);
  });

  it("preserves already-sanitized KaTeX runtime failures", async () => {
    const runtimeError = new NodeRenderError(
      NodeRenderErrorCode.RenderFailed,
      "Sanitized runtime failure",
    );
    const renderer = new KatexRenderer({
      runtime: new RejectingRuntime(runtimeError),
      assets: new FakeKatexAssets(),
    });

    const error = await captureError(renderer.render(request("math", "x^2"), CONTEXT));

    expect(error).toBe(runtimeError);
    expect(error).toMatchObject({
      stage: NodeRenderStage.Render,
      retryable: false,
    });
  });

  it("classifies KaTeX pre-screenshot dimension limits as layout", async () => {
    const dimensionError = new NodeRenderError(
      NodeRenderErrorCode.DimensionLimit,
      "Rendered image exceeds dimensions",
      { stage: NodeRenderStage.Layout, retryable: false },
    );
    const renderer = new KatexRenderer({
      runtime: new RejectingRuntime(dimensionError),
      assets: new FakeKatexAssets(),
    });

    await expect(renderer.render(request("math", "x^2"), CONTEXT)).rejects.toMatchObject({
      code: NodeRenderErrorCode.DimensionLimit,
      stage: NodeRenderStage.Layout,
      retryable: false,
    });
  });
});

describe("LocalKatexAssetLoader", () => {
  it("embeds local WOFF2 fonts once without network URLs", async () => {
    const loader = new LocalKatexAssetLoader();
    const first = await loader.loadCss();
    const second = await loader.loadCss();

    expect(first).toBe(second);
    expect(first).toContain("data:font/woff2;base64,");
    expect(first).not.toContain("url(fonts/");
    expect(first).not.toContain("https://");
  });
});

describe("isNodeRenderError", () => {
  it("recognises an error carrying the brand from another copy of the class", () => {
    // Stands in for the published build, where /renderers and /puppeteer each bundle
    // their own NodeRenderError and `instanceof` is false between them.
    class OtherCopy extends Error {
      readonly code = NodeRenderErrorCode.QueueFull;
      readonly stage = NodeRenderStage.Admission;
      readonly retryable = true;
    }
    Object.defineProperty(OtherCopy.prototype, Symbol.for("slackmark.error.nodeRender"), {
      value: true,
    });
    const error = new OtherCopy("queue full");

    expect(error instanceof NodeRenderError).toBe(false);
    expect(isNodeRenderError(error)).toBe(true);
  });

  it("rejects look-alikes, hostile getters, and non-objects", () => {
    const lookAlike = new Error("not ours");
    lookAlike.name = "NodeRenderError";
    const hostile = {
      get [Symbol.for("slackmark.error.nodeRender")](): never {
        throw new Error("hostile getter");
      },
    };

    expect(isNodeRenderError(lookAlike)).toBe(false);
    expect(isNodeRenderError(hostile)).toBe(false);
    for (const value of [undefined, null, 0, "", {}, []]) {
      expect(isNodeRenderError(value)).toBe(false);
    }
  });
});

describe("PNG output policy", () => {
  it("uses deterministic content-derived filenames", () => {
    expect(deterministicPngFilename("math", "x^2", "v1")).toBe(
      deterministicPngFilename("math", "x^2", "v1"),
    );
    expect(deterministicPngFilename("math", "x^2", "v1")).not.toBe(
      deterministicPngFilename("math", "x^3", "v1"),
    );
  });

  it("checks encoded byte and pixel limits", () => {
    const png = pngHeader(640, 320);
    expect(() =>
      assertPngLimits(png, {
        maxOutputBytes: 24,
        maxWidth: 640,
        maxHeight: 320,
      }),
    ).not.toThrow();
    expect(() =>
      assertPngLimits(png, {
        maxOutputBytes: 23,
        maxWidth: 640,
        maxHeight: 320,
      }),
    ).toThrow(expect.objectContaining({ code: NodeRenderErrorCode.OutputLimit }));
    expect(() =>
      assertPngLimits(png, {
        maxOutputBytes: 24,
        maxWidth: 639,
        maxHeight: 320,
      }),
    ).toThrow(expect.objectContaining({ code: NodeRenderErrorCode.DimensionLimit }));
  });

  it("rejects non-PNG bytes", () => {
    expect(() =>
      assertPngLimits(new Uint8Array(24), {
        maxOutputBytes: 24,
        maxWidth: 100,
        maxHeight: 100,
      }),
    ).toThrow(expect.objectContaining({ code: NodeRenderErrorCode.RenderFailed }));
  });
});

class RejectingRuntime implements RenderRuntime {
  readonly error: NodeRenderError;
  calls: number;

  constructor(
    error = new NodeRenderError(NodeRenderErrorCode.RenderFailed, "unexpected runtime call"),
  ) {
    this.error = error;
    this.calls = 0;
  }

  run<T>(_job: PuppeteerRenderJob<T>, _context: OperationContext): Promise<T> {
    this.calls += 1;
    return Promise.reject(this.error);
  }

  close(_context: OperationContext): Promise<void> {
    return Promise.resolve();
  }

  warmup(_context: OperationContext): Promise<void> {
    return Promise.resolve();
  }

  status(): WorkQueueStatus {
    return { accepting: true, active: 0, queued: 0, retainedBytes: 0 };
  }
}

class FakeKatexAssets implements KatexAssetLoader {
  loadCss(): Promise<string> {
    return Promise.resolve("");
  }

  loadScript(): Promise<string> {
    return Promise.resolve("");
  }
}

class FakeMermaidAssets implements MermaidAssetLoader {
  loadScript(): Promise<string> {
    return Promise.resolve("");
  }
}

function request(lang: string, source: string): RenderRequest {
  return { lang, source, altText: `${lang} image` };
}

function pngHeader(width: number, height: number): Uint8Array {
  const data = new Uint8Array(24);
  data.set([137, 80, 78, 71, 13, 10, 26, 10]);
  data.set([73, 72, 68, 82], 12);
  const view = new DataView(data.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return data;
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected promise to reject");
}
