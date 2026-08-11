import {
  ConfigurationError,
  OperationErrorCode,
  OperationShutdownError,
  RecordingReceiptCollector,
  attachReceipts,
  createConverter,
  isConfigurationError,
  isOperationError,
  lockReceiptSnapshot,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type ImageRenderer,
  type OperationContext,
  type OperationOptions,
  type ReceiptCollector,
  type SlackMarkConverter,
  type SlackUploader,
  type UploadReceipt,
} from "slackmark";
import type { LaunchOptions } from "puppeteer";

import { LocalKatexAssetLoader } from "./katex-assets.js";
import { KatexRenderer } from "./katex-renderer.js";
import type { KatexRendererOptions } from "./katex-renderer.js";
import { LocalMermaidAssetLoader } from "./mermaid-assets.js";
import { MermaidRenderer } from "./mermaid-renderer.js";
import type { MermaidRendererOptions } from "./mermaid-renderer.js";
import { NodeShutdownTimeoutError } from "./errors.js";
import { isPlainObject, snapshotNodeOptions } from "./node-options.js";
import { createOperationScope, type OperationScope } from "./operation-control.js";
import {
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
  type CloseBehavior,
  type RenderRuntime,
} from "./puppeteer-render-runtime.js";
import { NodeConverterState, type NodeConverterStatus } from "./status.js";
import { ScheduledSlackUploader, UploadScheduler } from "./upload-scheduler.js";

const DEFAULT_CLOSE_TIMEOUT_MS = 5_000;
const CORE_OPTION_KEYS = [
  "capabilities",
  "capabilityOverrides",
  "overflow",
  "strategy",
  "enableMath",
  "enableInlineMath",
  "enableFrontmatter",
  "mentionResolvers",
] as const;

type NodeConversionDefaults = Omit<
  ConvertOptions,
  "renderers" | "uploader" | "signal" | "timeoutMs"
>;

export interface NodeRenderingOptions {
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
  readonly launchOptions?: LaunchOptions | undefined;
  readonly mermaid?: Omit<MermaidRendererOptions, "runtime" | "assets"> | undefined;
  readonly math?: Omit<KatexRendererOptions, "runtime" | "assets"> | undefined;
}

export interface NodeUploadOptions {
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
}

export interface CreateNodeConverterOptions extends NodeConversionDefaults {
  readonly rendering?: NodeRenderingOptions | undefined;
  readonly upload?: NodeUploadOptions | undefined;
  readonly additionalRenderers?: ReadonlyArray<ImageRenderer> | undefined;
  readonly uploader?: SlackUploader | undefined;
}

export type NodeConvertOptions = NodeConversionDefaults &
  OperationOptions & {
    readonly uploader?: SlackUploader | undefined;
  };

export interface NodeCloseOptions extends OperationOptions {
  readonly behavior?: CloseBehavior | undefined;
}

export interface NodeConverter extends AsyncDisposable {
  convert(markdown: string, options?: NodeConvertOptions): Promise<ConversionResult>;
  convertToMessages(
    markdown: string,
    options?: NodeConvertOptions,
  ): Promise<ConversionMessagesResult>;
  warmup(options?: OperationOptions): Promise<void>;
  close(options?: NodeCloseOptions): Promise<void>;
  status(): NodeConverterStatus;
}

export interface ManagedNodeConverterDeps {
  readonly converter: SlackMarkConverter;
  readonly runtime: RenderRuntime;
  readonly defaultUploader: SlackUploader | undefined;
  readonly uploadScheduler: UploadScheduler;
  readonly warmupOperation: (operation: OperationContext) => Promise<void>;
}

export class ManagedNodeConverter implements NodeConverter {
  private readonly converter: SlackMarkConverter;
  private readonly runtime: RenderRuntime;
  private readonly defaultUploader: SlackUploader | undefined;
  private readonly uploadScheduler: UploadScheduler;
  private readonly warmupOperation: (operation: OperationContext) => Promise<void>;
  private readonly activeScopes: Set<OperationScope>;
  private readonly activeReceipts: Map<OperationScope, RecordingReceiptCollector>;
  private readonly idleResolvers: Array<() => void>;
  private activeOperations: number;
  private closePromise: Promise<void> | undefined;
  private state: NodeConverterStatus["state"];

  constructor(deps: ManagedNodeConverterDeps) {
    this.converter = deps.converter;
    this.runtime = deps.runtime;
    this.defaultUploader = deps.defaultUploader;
    this.uploadScheduler = deps.uploadScheduler;
    this.warmupOperation = deps.warmupOperation;
    this.activeScopes = new Set();
    this.activeReceipts = new Map();
    this.idleResolvers = [];
    this.activeOperations = 0;
    this.closePromise = undefined;
    this.state = NodeConverterState.Open;
  }

  convert(markdown: string, options: NodeConvertOptions = {}): Promise<ConversionResult> {
    try {
      const normalized = normalizeNodeConvertOptions(options);
      return this.runTracked(
        { signal: normalized.signal, timeoutMs: normalized.timeoutMs },
        (operation, receipts) =>
          this.converter.convertWithContext(
            markdown,
            prepareConversionOptions(normalized, this.defaultUploader, this.uploadScheduler),
            operation,
            receipts,
          ),
      );
    } catch (error) {
      return Promise.reject(normalizeConfigurationError(error));
    }
  }

  convertToMessages(
    markdown: string,
    options: NodeConvertOptions = {},
  ): Promise<ConversionMessagesResult> {
    try {
      const normalized = normalizeNodeConvertOptions(options);
      return this.runTracked(
        { signal: normalized.signal, timeoutMs: normalized.timeoutMs },
        (operation, receipts) =>
          this.converter.convertToMessagesWithContext(
            markdown,
            prepareConversionOptions(normalized, this.defaultUploader, this.uploadScheduler),
            operation,
            receipts,
          ),
      );
    } catch (error) {
      return Promise.reject(normalizeConfigurationError(error));
    }
  }

  warmup(options: OperationOptions = {}): Promise<void> {
    try {
      return this.runTracked(options, (operation) => this.warmupOperation(operation));
    } catch (error) {
      return Promise.reject(normalizeConfigurationError(error));
    }
  }

  close(options: NodeCloseOptions = {}): Promise<void> {
    if (this.closePromise !== undefined) {
      return this.closePromise;
    }
    let behavior: CloseBehavior;
    let scope: OperationScope;
    try {
      validateCloseOptions(options);
      behavior = options.behavior ?? "drain";
      scope = createOperationScope(
        {
          signal: options.signal,
          timeoutMs: options.timeoutMs ?? DEFAULT_CLOSE_TIMEOUT_MS,
        },
        "close",
      );
    } catch (error) {
      return Promise.reject(normalizeConfigurationError(error));
    }
    this.state = NodeConverterState.Closing;
    if (behavior === "cancel") {
      for (const active of this.activeScopes) {
        active.abortForShutdown("conversion");
      }
    }
    const closingReceipts = [...this.activeReceipts.values()];
    this.closePromise = this.finishClose(scope, behavior, closingReceipts);
    return this.closePromise;
  }

  status(): NodeConverterStatus {
    return Object.freeze({
      state: this.state,
      activeOperations: this.activeOperations,
      render: this.runtime.status(),
      upload: this.uploadScheduler.status(),
    });
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.close({ behavior: "cancel", timeoutMs: DEFAULT_CLOSE_TIMEOUT_MS });
  }

  private runTracked<T>(
    options: OperationOptions,
    operation: (context: OperationContext, receipts: ReceiptCollector) => Promise<T>,
  ): Promise<T> {
    if (this.state !== NodeConverterState.Open) {
      return Promise.reject(new OperationShutdownError("conversion_admission"));
    }
    const scope = createOperationScope(options, "conversion");
    const receipts = new RecordingReceiptCollector();
    this.activeScopes.add(scope);
    this.activeReceipts.set(scope, receipts);
    this.activeOperations += 1;
    const underlying = Promise.resolve().then(() => operation(scope.context, receipts));
    void underlying.then(
      () => {
        receipts.settle();
        this.finishTracked(scope);
        return undefined;
      },
      () => {
        receipts.settle();
        this.finishTracked(scope);
        return undefined;
      },
    );
    return scope.race(underlying).catch((error: unknown) => {
      throw lockReceiptSnapshot(attachReceipts(error, receipts.all(), receipts.settled()));
    });
  }

  private finishTracked(scope: OperationScope): void {
    scope.cleanup();
    this.activeScopes.delete(scope);
    this.activeReceipts.delete(scope);
    this.activeOperations -= 1;
    if (this.activeOperations === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private async finishClose(
    scope: OperationScope,
    behavior: CloseBehavior,
    closingReceipts: ReadonlyArray<RecordingReceiptCollector>,
  ): Promise<void> {
    try {
      await scope.race(this.waitForIdle());
      await Promise.all([
        this.uploadScheduler.close(scope.context, behavior),
        this.runtime.close(scope.context, behavior),
      ]);
      this.state = NodeConverterState.Closed;
    } catch (error) {
      this.state = NodeConverterState.CloseFailed;
      for (const active of this.activeScopes) {
        active.abortForShutdown("conversion");
      }
      const cleanupContext: OperationContext = {
        signal: undefined,
        deadlineMs: Date.now() + DEFAULT_CLOSE_TIMEOUT_MS,
      };
      void Promise.allSettled([
        this.uploadScheduler.close(cleanupContext, "cancel"),
        this.runtime.close(cleanupContext, "cancel"),
      ]);
      const receiptSnapshot = collectReceiptSnapshot(closingReceipts);
      const settledReceipts = collectSettledReceipts(closingReceipts);
      if (isOperationError(error) && error.code === OperationErrorCode.DeadlineExceeded) {
        throw new NodeShutdownTimeoutError(this.status(), receiptSnapshot, settledReceipts);
      }
      throw attachReceipts(error, receiptSnapshot, settledReceipts);
    } finally {
      scope.cleanup();
    }
  }

  private waitForIdle(): Promise<void> {
    if (this.activeOperations === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }
}

export function createNodeConverter(options: CreateNodeConverterOptions = {}): NodeConverter {
  try {
    validateNodeFactoryOptions(options);
    const launcher = new PuppeteerBrowserLauncher();
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      launchOptions: options.rendering?.launchOptions,
      concurrency: options.rendering?.concurrency,
      maxQueueSize: options.rendering?.maxQueueSize,
    });
    const mermaidAssets = new LocalMermaidAssetLoader();
    const katexAssets = new LocalKatexAssetLoader();
    const builtInRenderers: ReadonlyArray<ImageRenderer> = [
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
      capabilities: options.capabilities,
      capabilityOverrides: options.capabilityOverrides,
      overflow: options.overflow,
      strategy: options.strategy,
      enableMath: options.enableMath ?? true,
      enableInlineMath: options.enableInlineMath,
      enableFrontmatter: options.enableFrontmatter,
      mentionResolvers: options.mentionResolvers,
      renderers: [...builtInRenderers, ...(options.additionalRenderers ?? [])],
    });
    const uploadScheduler = new UploadScheduler({
      concurrency: options.upload?.concurrency ?? 2,
      maxQueueSize: options.upload?.maxQueueSize ?? 16,
    });
    return new ManagedNodeConverter({
      converter,
      runtime,
      defaultUploader: options.uploader,
      uploadScheduler,
      warmupOperation: (operation) =>
        runtime.run(async () => {
          await Promise.all([
            mermaidAssets.loadScript(),
            katexAssets.loadScript(),
            katexAssets.loadCss(),
          ]);
        }, operation),
    });
  } catch (error) {
    if (isConfigurationError(error)) {
      throw error;
    }
    const detail = error instanceof Error ? `: ${error.message}` : "";
    throw new ConfigurationError(`Invalid slackmark-node configuration${detail}`, {
      code: "invalid_node_configuration",
      stage: "configuration",
      cause: error,
    });
  }
}

function prepareConversionOptions(
  options: NodeConvertOptions,
  defaultUploader: SlackUploader | undefined,
  scheduler: UploadScheduler,
): ConvertOptions {
  const {
    signal: _signal,
    timeoutMs: _timeoutMs,
    uploader: perCallUploader,
    ...conversionOptions
  } = options;
  const uploader = perCallUploader ?? defaultUploader;
  return {
    ...conversionOptions,
    uploader: uploader === undefined ? undefined : new ScheduledSlackUploader(scheduler, uploader),
  };
}

function validateNodeFactoryOptions(options: CreateNodeConverterOptions): void {
  validateKnownPlainObject(
    options,
    [...CORE_OPTION_KEYS, "rendering", "upload", "additionalRenderers", "uploader"],
    "options",
  );
  if (options.rendering !== undefined) {
    validateKnownPlainObject(
      options.rendering,
      ["concurrency", "maxQueueSize", "launchOptions", "mermaid", "math"],
      "rendering",
    );
    if (options.rendering.mermaid !== undefined) {
      rejectUserRendererBag(options.rendering.mermaid, "rendering.mermaid");
    }
    if (options.rendering.math !== undefined) {
      rejectUserRendererBag(options.rendering.math, "rendering.math");
    }
  }
  if (options.upload !== undefined) {
    validateKnownPlainObject(options.upload, ["concurrency", "maxQueueSize"], "upload");
  }
  if (options.additionalRenderers !== undefined && !Array.isArray(options.additionalRenderers)) {
    throw new ConfigurationError("additionalRenderers must be an array", {
      code: "invalid_renderer",
      stage: "configuration",
    });
  }
  validateUploader(options.uploader);
}

function normalizeNodeConvertOptions(options: NodeConvertOptions): NodeConvertOptions {
  const normalized = snapshotNodeOptions(
    options,
    [...CORE_OPTION_KEYS, "uploader", "signal", "timeoutMs"],
    "conversion options",
  );
  validateUploader(normalized.uploader);
  return normalized;
}

function validateCloseOptions(options: NodeCloseOptions): void {
  validateKnownPlainObject(options, ["behavior", "signal", "timeoutMs"], "close options");
  if (
    options.behavior !== undefined &&
    options.behavior !== "drain" &&
    options.behavior !== "cancel"
  ) {
    throw new ConfigurationError('close.behavior must be "drain" or "cancel"', {
      code: "invalid_close_behavior",
      stage: "configuration",
    });
  }
}

function rejectUserRendererBag(value: unknown, label: string): void {
  if (!isPlainObject(value)) {
    throw new ConfigurationError(`${label} must be a plain object`, {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  // Factory overwrites these after spread. Constructors must accept them, so
  // they would otherwise be silently ignored on the public mermaid/math bags.
  for (const key of ["runtime", "assets"] as const) {
    if (Object.hasOwn(value as object, key)) {
      throw new ConfigurationError(`Unknown ${label} option: ${key}`, {
        code: "invalid_option",
        stage: "configuration",
      });
    }
  }
}

function validateKnownPlainObject(
  value: unknown,
  allowed: ReadonlyArray<string>,
  label: string,
): void {
  if (!isPlainObject(value)) {
    throw new ConfigurationError(`${label} must be a plain object`, {
      code: "invalid_option",
      stage: "configuration",
    });
  }
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(value as object)) {
    if (!allowedKeys.has(key)) {
      throw new ConfigurationError(`Unknown ${label} option: ${key}`, {
        code: "invalid_option",
        stage: "configuration",
      });
    }
  }
}

function validateUploader(uploader: SlackUploader | undefined): void {
  if (uploader === undefined) {
    return;
  }
  try {
    if (
      (typeof uploader !== "object" && typeof uploader !== "function") ||
      uploader === null ||
      typeof Reflect.get(uploader, "upload") !== "function"
    ) {
      throw new TypeError("upload must be a function");
    }
  } catch (cause) {
    throw new ConfigurationError("uploader is invalid", {
      code: "invalid_uploader",
      stage: "configuration",
      cause,
    });
  }
}

function collectReceiptSnapshot(
  collectors: ReadonlyArray<RecordingReceiptCollector>,
): ReadonlyArray<UploadReceipt> {
  return Object.freeze(collectors.flatMap((collector) => collector.all()));
}

async function collectSettledReceipts(
  collectors: ReadonlyArray<RecordingReceiptCollector>,
): Promise<ReadonlyArray<UploadReceipt>> {
  try {
    const settled = await Promise.all(collectors.map((collector) => collector.settled()));
    return Object.freeze(settled.flat());
  } catch {
    return collectReceiptSnapshot(collectors);
  }
}

function normalizeConfigurationError(error: unknown): unknown {
  return isConfigurationError(error)
    ? error
    : new ConfigurationError("Node converter options could not be read", {
        code: "invalid_option",
        stage: "configuration",
        cause: error,
      });
}
