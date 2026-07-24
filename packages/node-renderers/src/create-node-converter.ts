import {
  ConfigurationError,
  OperationDeadlineExceededError,
  OperationShutdownError,
  attachReceipts,
  createConverter,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type ImageRenderer,
  type OperationContext,
  type OperationOptions,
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
import { createOperationScope, isPlainObject, type OperationScope } from "./operation-control.js";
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
  private readonly idleResolvers: Array<() => void>;
  private readonly knownReceipts: UploadReceipt[];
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
    this.idleResolvers = [];
    this.knownReceipts = [];
    this.activeOperations = 0;
    this.closePromise = undefined;
    this.state = NodeConverterState.Open;
  }

  convert(markdown: string, options: NodeConvertOptions = {}): Promise<ConversionResult> {
    try {
      validateNodeConvertOptions(options);
      return this.runTracked(
        { signal: options.signal, timeoutMs: options.timeoutMs },
        (operation) =>
          this.converter.convertWithContext(
            markdown,
            prepareConversionOptions(options, this.defaultUploader, this.uploadScheduler),
            operation,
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
      validateNodeConvertOptions(options);
      return this.runTracked(
        { signal: options.signal, timeoutMs: options.timeoutMs },
        (operation) =>
          this.converter.convertToMessagesWithContext(
            markdown,
            prepareConversionOptions(options, this.defaultUploader, this.uploadScheduler),
            operation,
          ),
      );
    } catch (error) {
      return Promise.reject(normalizeConfigurationError(error));
    }
  }

  warmup(options: OperationOptions = {}): Promise<void> {
    try {
      return this.runTracked(options, this.warmupOperation);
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
      throw normalizeConfigurationError(error);
    }
    this.state = NodeConverterState.Closing;
    if (behavior === "cancel") {
      for (const active of this.activeScopes) {
        active.abortForShutdown("conversion");
      }
    }
    this.closePromise = this.finishClose(scope, behavior);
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
    operation: (context: OperationContext) => Promise<T>,
  ): Promise<T> {
    if (this.state !== NodeConverterState.Open) {
      return Promise.reject(
        attachReceipts(new OperationShutdownError("conversion_admission"), this.receipts()),
      );
    }
    const scope = createOperationScope(options, "conversion");
    this.activeScopes.add(scope);
    this.activeOperations += 1;
    const underlying = Promise.resolve().then(() => operation(scope.context));
    void underlying.then(
      (value) => {
        this.recordReceipts(value);
        this.finishTracked(scope);
        return undefined;
      },
      (error: unknown) => {
        this.recordReceipts(error);
        this.finishTracked(scope);
        return undefined;
      },
    );
    return scope.race(underlying);
  }

  private finishTracked(scope: OperationScope): void {
    scope.cleanup();
    this.activeScopes.delete(scope);
    this.activeOperations -= 1;
    if (this.activeOperations === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private async finishClose(scope: OperationScope, behavior: CloseBehavior): Promise<void> {
    try {
      await scope.race(this.waitForIdle());
      await Promise.all([
        this.uploadScheduler.close(scope.context, behavior),
        this.runtime.close(scope.context, behavior),
      ]);
      this.state = NodeConverterState.Closed;
    } catch (error) {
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
      if (error instanceof OperationDeadlineExceededError) {
        throw new NodeShutdownTimeoutError(this.status(), this.receipts());
      }
      throw attachReceipts(error, this.receipts());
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

  private recordReceipts(value: unknown): void {
    if (typeof value !== "object" || value === null) {
      return;
    }
    try {
      const receipts = Reflect.get(value, "receipts");
      if (Array.isArray(receipts)) {
        for (const receipt of receipts) {
          if (isUploadReceipt(receipt)) {
            this.knownReceipts.push(Object.freeze({ ...receipt }));
          }
        }
      }
    } catch {
      // Unknown collaborator errors may expose throwing getters.
    }
  }

  private receipts(): ReadonlyArray<UploadReceipt> {
    return Object.freeze([...this.knownReceipts]);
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
    const additionalRenderers = Object.freeze([...(options.additionalRenderers ?? [])]);
    validateRendererIdentities(builtInRenderers, additionalRenderers);
    const converter = createConverter({
      ...pickConversionDefaults(options),
      enableMath: options.enableMath ?? true,
      renderers: [...builtInRenderers, ...additionalRenderers],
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
    if (error instanceof ConfigurationError) {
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

function pickConversionDefaults(options: NodeConversionDefaults): NodeConversionDefaults {
  return {
    capabilities: options.capabilities,
    capabilityOverrides: options.capabilityOverrides,
    overflow: options.overflow,
    strategy: options.strategy,
    enableMath: options.enableMath,
    enableFrontmatter: options.enableFrontmatter,
    mentionResolvers: options.mentionResolvers,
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
    if (options.rendering.launchOptions !== undefined) {
      validateKnownPlainObject(
        options.rendering.launchOptions,
        Object.keys(options.rendering.launchOptions),
        "rendering.launchOptions",
      );
    }
    if (options.rendering.mermaid !== undefined) {
      validateKnownPlainObject(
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
      validateKnownPlainObject(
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

function validateNodeConvertOptions(options: NodeConvertOptions): void {
  validateKnownPlainObject(
    options,
    [...CORE_OPTION_KEYS, "uploader", "signal", "timeoutMs"],
    "conversion options",
  );
  validateUploader(options.uploader);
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

function validateRendererIdentities(
  builtIns: ReadonlyArray<ImageRenderer>,
  additional: ReadonlyArray<ImageRenderer>,
): void {
  const ids = new Set<string>();
  for (const renderer of [...builtIns, ...additional]) {
    let id: unknown;
    let output: unknown;
    let canRender: unknown;
    let render: unknown;
    try {
      id = Reflect.get(renderer as object, "id");
      output = Reflect.get(renderer as object, "output");
      canRender = Reflect.get(renderer as object, "canRender");
      render = Reflect.get(renderer as object, "render");
    } catch (cause) {
      throw new ConfigurationError("Renderer id could not be read", {
        code: "invalid_renderer",
        stage: "configuration",
        cause,
      });
    }
    if (
      typeof id !== "string" ||
      id.length === 0 ||
      (output !== "url" && output !== "bytes" && output !== "both") ||
      typeof canRender !== "function" ||
      typeof render !== "function"
    ) {
      throw new ConfigurationError("Renderer descriptor is invalid", {
        code: "invalid_renderer",
        stage: "configuration",
      });
    }
    if (ids.has(id)) {
      throw new ConfigurationError(`Duplicate renderer id: ${id}`, {
        code: "duplicate_renderer_id",
        stage: "configuration",
      });
    }
    ids.add(id);
  }
}

function isUploadReceipt(value: unknown): value is UploadReceipt {
  try {
    return typeof value === "object" && value !== null && Reflect.get(value, "kind") === "upload";
  } catch {
    return false;
  }
}

function normalizeConfigurationError(error: unknown): unknown {
  return error instanceof ConfigurationError
    ? error
    : new ConfigurationError("Node converter options could not be read", {
        code: "invalid_option",
        stage: "configuration",
        cause: error,
      });
}
