import {
  ConfigurationError,
  OperationShutdownError,
  createConverter,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type OperationControl,
  type SlackUploader,
  type SlackMarkConverter,
} from "slackmark";
import type { LaunchOptions } from "puppeteer";

import { KatexRenderer } from "./katex-renderer.js";
import type { KatexRendererOptions } from "./katex-renderer.js";
import { LocalKatexAssetLoader } from "./katex-assets.js";
import { LocalMermaidAssetLoader } from "./mermaid-assets.js";
import { MermaidRenderer } from "./mermaid-renderer.js";
import type { MermaidRendererOptions } from "./mermaid-renderer.js";
import { PuppeteerBrowserLauncher, PuppeteerRenderRuntime } from "./puppeteer-render-runtime.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";
import { OperationScope } from "./operation-control.js";
import { ScheduledSlackUploader, UploadScheduler } from "./upload-scheduler.js";

type NodeConverterDefaults = Omit<ConvertOptions, "renderers" | "uploader" | "control">;
export type NodeConvertOptions = Omit<ConvertOptions, "renderers" | "uploader" | "control"> & {
  readonly uploader?: SlackUploader | undefined;
  readonly control: OperationControl;
};

export interface NodeRenderingOptions {
  /** Maximum concurrent browser render jobs. Default: 2. */
  readonly concurrency?: number | undefined;
  /** Maximum browser jobs waiting for admission. Default: 32. */
  readonly maxQueueSize?: number | undefined;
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
}

/**
 * Reusable converter that owns its shared Chromium runtime.
 */
export interface NodeConverter {
  convert(markdown: string, options: NodeConvertOptions): Promise<ConversionResult>;
  convertToMessages(
    markdown: string,
    options: NodeConvertOptions,
  ): Promise<ConversionMessagesResult>;
  /** Launch Chromium and load local renderer assets without converting Markdown. */
  warmup(control: OperationControl): Promise<void>;
  close(control: OperationControl): Promise<void>;
}

export interface ManagedNodeConverterDeps {
  readonly converter: SlackMarkConverter;
  readonly runtime: RenderRuntime;
  readonly uploadScheduler: UploadScheduler;
  readonly warmupOperation: (control: OperationControl) => Promise<void>;
}

/**
 * Resource-owning implementation returned by {@link createNodeConverter}.
 * Exported from this module for tests, but not from the package entrypoint.
 */
export class ManagedNodeConverter implements NodeConverter {
  private readonly converter: SlackMarkConverter;
  private readonly runtime: RenderRuntime;
  private readonly uploadScheduler: UploadScheduler;
  private readonly warmupOperation: (control: OperationControl) => Promise<void>;
  private readonly activeScopes: Set<OperationScope>;
  private readonly idleResolvers: Array<() => void>;
  private activeConversions: number;
  private closePromise: Promise<void> | undefined;
  private closing: boolean;

  constructor(deps: ManagedNodeConverterDeps) {
    this.converter = deps.converter;
    this.runtime = deps.runtime;
    this.uploadScheduler = deps.uploadScheduler;
    this.warmupOperation = deps.warmupOperation;
    this.activeScopes = new Set();
    this.idleResolvers = [];
    this.activeConversions = 0;
    this.closePromise = undefined;
    this.closing = false;
  }

  convert(markdown: string, options: NodeConvertOptions): Promise<ConversionResult> {
    try {
      validateNodeConvertOptions(options);
      return this.runConversion(options.control, (control) =>
        this.convertOne(markdown, options, control),
      );
    } catch (error) {
      return Promise.reject(error);
    }
  }

  convertToMessages(
    markdown: string,
    options: NodeConvertOptions,
  ): Promise<ConversionMessagesResult> {
    try {
      validateNodeConvertOptions(options);
      return this.runConversion(options.control, (control) =>
        this.convertMany(markdown, options, control),
      );
    } catch (error) {
      return Promise.reject(error);
    }
  }

  warmup(control: OperationControl): Promise<void> {
    return this.runConversion(control, this.warmupOperation);
  }

  close(control: OperationControl): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    const closeScope = new OperationScope(control, "close");
    this.closing = true;
    for (const scope of this.activeScopes) {
      scope.abortForShutdown("conversion");
    }
    this.closePromise = this.finishClose(closeScope).finally(() => {
      closeScope.cleanup();
    });
    return this.closePromise;
  }

  private runConversion<T>(
    control: OperationControl,
    operation: (scopedControl: OperationControl) => Promise<T>,
  ): Promise<T> {
    if (this.closing) {
      return Promise.reject(new OperationShutdownError("conversion_admission"));
    }
    const scope = new OperationScope(control, "conversion");
    this.activeScopes.add(scope);
    this.activeConversions += 1;
    return Promise.resolve()
      .then(() => scope.race(operation(scope.control)))
      .finally(() => {
        scope.cleanup();
        this.activeScopes.delete(scope);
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
    options: NodeConvertOptions,
    control: OperationControl,
  ): Promise<ConversionResult> {
    const prepared = prepareConversionOptions(options, control, this.uploadScheduler);
    return this.converter.convert(markdown, prepared);
  }

  private async convertMany(
    markdown: string,
    options: NodeConvertOptions,
    control: OperationControl,
  ): Promise<ConversionMessagesResult> {
    const prepared = prepareConversionOptions(options, control, this.uploadScheduler);
    return this.converter.convertToMessages(markdown, prepared);
  }

  private async finishClose(closeScope: OperationScope): Promise<void> {
    const results = await Promise.allSettled([
      closeScope.race(this.waitForIdle()),
      this.uploadScheduler.close(closeScope.control),
      this.runtime.close(closeScope.control),
    ]);
    for (const result of results) {
      if (result.status === "rejected") {
        throw result.reason;
      }
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.activeConversions === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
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
      uploadScheduler,
      warmupOperation: (control) =>
        runtime.run(async () => {
          await Promise.all([
            mermaidAssets.loadScript(),
            katexAssets.loadScript(),
            katexAssets.loadCss(),
          ]);
        }, control),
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
  validateKnownKeys(options, ["rendering", "conversionDefaults"], "options");
  if (options.rendering !== undefined) {
    assertPlainObject(options.rendering, "rendering");
    validateKnownKeys(
      options.rendering,
      [
        "concurrency",
        "maxQueueSize",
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
      "control",
    ],
    "conversion options",
  );
  if (!("control" in options)) {
    throw new ConfigurationError("conversion options must include OperationControl", {
      code: "invalid_operation_control",
      stage: "configuration",
    });
  }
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
  options: NodeConvertOptions,
  control: OperationControl,
  uploadScheduler: UploadScheduler,
): ConvertOptions {
  validateNodeConvertOptions(options);
  const { control: _requestedControl, uploader, ...conversionOptions } = options;
  return {
    ...conversionOptions,
    uploader:
      uploader === undefined ? undefined : new ScheduledSlackUploader(uploadScheduler, uploader),
    control,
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
