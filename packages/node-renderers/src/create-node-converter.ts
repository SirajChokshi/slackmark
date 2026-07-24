import {
  ConfigurationError,
  createConverter,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type OperationContext,
  type SlackUploader,
  type SlackMarkConverter,
} from "slackmark";
import type { LaunchOptions } from "puppeteer";

import { KatexRenderer } from "./katex-renderer.js";
import type { KatexRendererOptions } from "./katex-renderer.js";
import { LocalKatexAssetLoader } from "./katex-assets.js";
import { NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import { LocalMermaidAssetLoader } from "./mermaid-assets.js";
import { MermaidRenderer } from "./mermaid-renderer.js";
import type { MermaidRendererOptions } from "./mermaid-renderer.js";
import { PuppeteerBrowserLauncher, PuppeteerRenderRuntime } from "./puppeteer-render-runtime.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";
import { ScheduledSlackUploader, UploadScheduler } from "./upload-scheduler.js";

type NodeConverterDefaults = Omit<ConvertOptions, "renderers" | "uploader" | "signal" | "deadline">;
export type NodeConvertOptions = Omit<ConvertOptions, "renderers" | "signal" | "deadline"> & {
  readonly uploader?: SlackUploader | undefined;
  readonly signal?: AbortSignal | undefined;
  /** Whole-conversion deadline relative to call time, in milliseconds. */
  readonly deadlineMs?: number | undefined;
};

export interface NodeRenderingOptions {
  /** Maximum concurrent browser render jobs. Default: 2. */
  readonly concurrency?: number | undefined;
  /** Maximum browser jobs waiting for admission. Default: 32. */
  readonly maxQueueSize?: number | undefined;
  /** Browser launch deadline in milliseconds. Default: 10,000. */
  readonly launchTimeoutMs?: number | undefined;
  /** Per-render deadline including queue wait, in milliseconds. Default: 10,000. */
  readonly perRenderTimeoutMs?: number | undefined;
  /** Context/browser cleanup deadline in milliseconds. Default: 2,000. */
  readonly cleanupTimeoutMs?: number | undefined;
  /** Maximum concurrent Slack uploads across conversions. Default: 2. */
  readonly uploadConcurrency?: number | undefined;
  /** Maximum Slack uploads waiting for admission. Default: 16. */
  readonly maxPendingUploads?: number | undefined;
  /** Puppeteer launch options; changing sandbox/network flags affects security. */
  readonly launchOptions?: LaunchOptions | undefined;
  readonly mermaid?: Omit<MermaidRendererOptions, "runtime" | "assets"> | undefined;
  readonly math?: Omit<KatexRendererOptions, "runtime" | "assets"> | undefined;
}

export interface CreateNodeConverterOptions {
  readonly rendering?: NodeRenderingOptions | undefined;
  readonly conversionDefaults?: NodeConverterDefaults | undefined;
  /** Optional default uploader; per-call uploader overrides it. */
  readonly uploader?: SlackUploader | undefined;
}

/**
 * Reusable converter that owns its shared Chromium runtime.
 */
export interface NodeConverter extends AsyncDisposable {
  convert(markdown: string, options?: NodeConvertOptions): Promise<ConversionResult>;
  convertToMessages(
    markdown: string,
    options?: NodeConvertOptions,
  ): Promise<ConversionMessagesResult>;
  /** Launch Chromium and load local renderer assets without converting Markdown. */
  warmup(options?: OperationContext): Promise<void>;
  close(): Promise<void>;
}

export interface ManagedNodeConverterDeps {
  readonly converter: SlackMarkConverter;
  readonly runtime: RenderRuntime;
  readonly defaultUploader: SlackUploader | undefined;
  readonly uploadScheduler: UploadScheduler;
  readonly warmupOperation: (context: OperationContext) => Promise<void>;
}

/**
 * Resource-owning implementation returned by {@link createNodeConverter}.
 * Exported from this module for tests, but not from the package entrypoint.
 */
export class ManagedNodeConverter implements NodeConverter {
  private readonly converter: SlackMarkConverter;
  private readonly runtime: RenderRuntime;
  private readonly defaultUploader: SlackUploader | undefined;
  private readonly uploadScheduler: UploadScheduler;
  private readonly warmupOperation: (context: OperationContext) => Promise<void>;
  private readonly idleResolvers: Array<() => void>;
  private activeConversions: number;
  private closePromise: Promise<void> | undefined;
  private closing: boolean;

  constructor(deps: ManagedNodeConverterDeps) {
    this.converter = deps.converter;
    this.runtime = deps.runtime;
    this.defaultUploader = deps.defaultUploader;
    this.uploadScheduler = deps.uploadScheduler;
    this.warmupOperation = deps.warmupOperation;
    this.idleResolvers = [];
    this.activeConversions = 0;
    this.closePromise = undefined;
    this.closing = false;
  }

  convert(markdown: string, options?: NodeConvertOptions): Promise<ConversionResult> {
    return this.runConversion(() => this.convertOne(markdown, options));
  }

  convertToMessages(
    markdown: string,
    options?: NodeConvertOptions,
  ): Promise<ConversionMessagesResult> {
    return this.runConversion(() => this.convertMany(markdown, options));
  }

  warmup(options: OperationContext = {}): Promise<void> {
    return this.runConversion(async () => {
      try {
        await this.warmupOperation(options);
      } catch (error) {
        throw setupError(error);
      }
    });
  }

  close(): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    this.closing = true;
    this.closePromise = this.finishClose();
    return this.closePromise;
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.close();
  }

  private runConversion<T>(operation: () => Promise<T>): Promise<T> {
    if (this.closing) {
      return Promise.reject(
        new NodeRenderError(NodeRenderErrorCode.Closed, "Node converter is closed"),
      );
    }
    this.activeConversions += 1;
    return Promise.resolve()
      .then(operation)
      .finally(() => {
        this.activeConversions -= 1;
        if (this.activeConversions === 0) {
          for (const resolve of this.idleResolvers.splice(0)) {
            resolve();
          }
        }
      });
  }

  private async convertOne(
    markdown: string,
    options: NodeConvertOptions | undefined,
  ): Promise<ConversionResult> {
    const prepared = prepareConversionOptions(options, this.defaultUploader, this.uploadScheduler);
    try {
      return await this.converter.convert(markdown, prepared.options);
    } finally {
      prepared.cleanup();
    }
  }

  private async convertMany(
    markdown: string,
    options: NodeConvertOptions | undefined,
  ): Promise<ConversionMessagesResult> {
    const prepared = prepareConversionOptions(options, this.defaultUploader, this.uploadScheduler);
    try {
      return await this.converter.convertToMessages(markdown, prepared.options);
    } finally {
      prepared.cleanup();
    }
  }

  private async finishClose(): Promise<void> {
    if (this.activeConversions > 0) {
      await new Promise<void>((resolve) => {
        this.idleResolvers.push(resolve);
      });
    }
    await this.runtime.close();
  }
}

/**
 * Compose local Mermaid/KaTeX renderers, Slack upload, and core conversion.
 */
export function createNodeConverter(options: CreateNodeConverterOptions = {}): NodeConverter {
  try {
    validateNodeOptions(options);
    const launcher = new PuppeteerBrowserLauncher();
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      launchOptions: options.rendering?.launchOptions,
      concurrency: options.rendering?.concurrency,
      maxQueueSize: options.rendering?.maxQueueSize,
      launchTimeoutMs: options.rendering?.launchTimeoutMs,
      perRenderTimeoutMs: options.rendering?.perRenderTimeoutMs,
      cleanupTimeoutMs: options.rendering?.cleanupTimeoutMs,
    });
    const mermaidAssets = new LocalMermaidAssetLoader();
    const katexAssets = new LocalKatexAssetLoader();
    const renderers = [
      new MermaidRenderer({
        ...options.rendering?.mermaid,
        runtime,
        assets: mermaidAssets,
      }),
      new KatexRenderer({
        ...options.rendering?.math,
        runtime,
        assets: katexAssets,
      }),
    ];
    const converter = createConverter({
      ...options.conversionDefaults,
      enableMath: options.conversionDefaults?.enableMath ?? true,
      renderers,
    });
    const uploadScheduler = new UploadScheduler({
      concurrency: options.rendering?.uploadConcurrency ?? 2,
      maxQueueSize: options.rendering?.maxPendingUploads ?? 16,
    });
    return new ManagedNodeConverter({
      converter,
      runtime,
      defaultUploader: options.uploader,
      uploadScheduler,
      warmupOperation: async (context) => {
        await Promise.all([
          mermaidAssets.loadScript(),
          katexAssets.loadScript(),
          katexAssets.loadCss(),
          runtime.warmup(context),
        ]);
      },
    });
  } catch (error) {
    if (error instanceof ConfigurationError) {
      throw error;
    }
    const detail = error instanceof Error ? `: ${error.message}` : "";
    throw new ConfigurationError(`Invalid slackmark-node configuration${detail}`, {
      cause: error,
    });
  }
}

function validateNodeOptions(options: CreateNodeConverterOptions): void {
  assertPlainObject(options, "options");
  validateKnownKeys(options, ["rendering", "conversionDefaults", "uploader"], "options");
  if (options.rendering !== undefined) {
    assertPlainObject(options.rendering, "rendering");
    validateKnownKeys(
      options.rendering,
      [
        "concurrency",
        "maxQueueSize",
        "launchTimeoutMs",
        "perRenderTimeoutMs",
        "cleanupTimeoutMs",
        "uploadConcurrency",
        "maxPendingUploads",
        "launchOptions",
        "mermaid",
        "math",
      ],
      "rendering",
    );
    if (options.rendering.mermaid !== undefined) {
      assertPlainObject(options.rendering.mermaid, "rendering.mermaid");
      validateKnownKeys(
        options.rendering.mermaid,
        [
          "theme",
          "backgroundColor",
          "deviceScaleFactor",
          "maxSourceChars",
          "maxEdges",
          "maxOutputBytes",
          "maxWidth",
          "maxHeight",
        ],
        "rendering.mermaid",
      );
    }
    if (options.rendering.math !== undefined) {
      assertPlainObject(options.rendering.math, "rendering.math");
      validateKnownKeys(
        options.rendering.math,
        [
          "backgroundColor",
          "deviceScaleFactor",
          "fontSizePx",
          "paddingPx",
          "maxExpand",
          "maxSize",
          "maxSourceChars",
          "maxOutputBytes",
          "maxWidth",
          "maxHeight",
        ],
        "rendering.math",
      );
    }
    if (options.rendering.launchOptions !== undefined) {
      assertPlainObject(options.rendering.launchOptions, "rendering.launchOptions");
    }
  }
  if (options.conversionDefaults !== undefined) {
    assertPlainObject(options.conversionDefaults, "conversionDefaults");
    validateKnownKeys(
      options.conversionDefaults,
      [
        "capabilities",
        "capabilityOverrides",
        "overflow",
        "strategy",
        "enableMath",
        "enableFrontmatter",
        "mentionResolvers",
      ],
      "conversionDefaults",
    );
  }
}

function validateNodeConvertOptions(options: unknown): void {
  if (options === undefined) {
    return;
  }
  if (!isPlainObject(options)) {
    throw new ConfigurationError("conversion options must be a plain object", {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  if ("renderers" in options) {
    throw new ConfigurationError(
      "NodeConverter owns renderers; configure custom renderers with slackmark.createConverter()",
    );
  }
  validateKnownKeys(
    options,
    [
      "capabilities",
      "capabilityOverrides",
      "overflow",
      "strategy",
      "uploader",
      "enableMath",
      "enableFrontmatter",
      "mentionResolvers",
      "signal",
      "deadlineMs",
    ],
    "conversion options",
  );
}

function assertPlainObject(value: unknown, path: string): void {
  if (!isPlainObject(value)) {
    throw new ConfigurationError(`${path} must be a plain object`, {
      code: "invalid_option",
      stage: "configuration",
    });
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function prepareConversionOptions(
  options: NodeConvertOptions | undefined,
  defaultUploader: SlackUploader | undefined,
  uploadScheduler: UploadScheduler,
): {
  readonly options: ConvertOptions;
  cleanup(): void;
} {
  validateNodeConvertOptions(options);
  const {
    deadlineMs,
    signal: callerSignal,
    uploader: perCallUploader,
    ...conversionOptions
  } = options ?? {};
  if (deadlineMs !== undefined && (!Number.isFinite(deadlineMs) || deadlineMs <= 0)) {
    throw new ConfigurationError("deadlineMs must be positive", {
      code: "invalid_deadline",
      stage: "configuration",
    });
  }

  const controller = new AbortController();
  const abortFromCaller = (): void => {
    controller.abort(callerSignal?.reason);
  };
  if (callerSignal?.aborted === true) {
    abortFromCaller();
  } else {
    callerSignal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  const deadline = deadlineMs === undefined ? undefined : Date.now() + deadlineMs;
  const timeout =
    deadlineMs === undefined
      ? undefined
      : setTimeout(() => {
          controller.abort(
            new NodeRenderError(NodeRenderErrorCode.Timeout, "Conversion deadline exceeded", {
              stage: "conversion",
              retryable: true,
            }),
          );
        }, deadlineMs);
  const uploader = perCallUploader ?? defaultUploader;

  return {
    options: {
      ...conversionOptions,
      uploader:
        uploader === undefined ? undefined : new ScheduledSlackUploader(uploadScheduler, uploader),
      signal: controller.signal,
      deadline,
    },
    cleanup: (): void => {
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }
      callerSignal?.removeEventListener("abort", abortFromCaller);
    },
  };
}

function validateKnownKeys(value: object, allowed: ReadonlyArray<string>, label: string): void {
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new ConfigurationError(`Unknown ${label} option: ${key}`, {
        code: "invalid_option",
        stage: "configuration",
      });
    }
  }
}

function setupError(error: unknown): unknown {
  if (error instanceof NodeRenderError) {
    if (error.code === NodeRenderErrorCode.BrowserBinaryMissing) {
      return new ConfigurationError("Chromium executable is unavailable", {
        code: "browser_binary_missing",
        stage: "launch",
        cause: error,
      });
    }
    if (error.code === NodeRenderErrorCode.AssetMissing) {
      return new ConfigurationError("Renderer browser assets are unavailable", {
        code: "asset_missing",
        stage: "asset_load",
        cause: error,
      });
    }
  }
  return error;
}
