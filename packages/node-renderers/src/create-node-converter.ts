import {
  ConfigurationError,
  createConverter,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type SlackMarkConverter,
} from "slackmark";
import { FetchSlackUploader } from "slackmark/slack";
import type { LaunchOptions } from "puppeteer";

import { KatexRenderer } from "./katex-renderer.js";
import type { KatexRendererOptions } from "./katex-renderer.js";
import { LocalKatexAssetLoader } from "./katex-assets.js";
import { NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import { MermaidCliRenderer } from "./mermaid-cli-renderer.js";
import type { MermaidCliRendererOptions } from "./mermaid-cli-renderer.js";
import {
  NetworkPolicy,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
} from "./puppeteer-render-runtime.js";
import type {
  NetworkPolicy as NetworkPolicyName,
  RenderRuntime,
} from "./puppeteer-render-runtime.js";

type NodeConverterDefaults = Omit<ConvertOptions, "renderers" | "uploader">;
type NodeConvertOptions = Omit<ConvertOptions, "renderers" | "uploader">;

export interface NodeRenderingOptions {
  readonly concurrency?: number | undefined;
  readonly maxQueueSize?: number | undefined;
  readonly timeoutMs?: number | undefined;
  readonly networkPolicy?: NetworkPolicyName | undefined;
  readonly launchOptions?: LaunchOptions | undefined;
  readonly mermaid?: Omit<MermaidCliRendererOptions, "runtime"> | undefined;
  readonly math?: Omit<KatexRendererOptions, "runtime" | "assets"> | undefined;
}

export interface CreateNodeConverterOptions {
  readonly slackToken: string;
  readonly channelId?: string | undefined;
  readonly render?: NodeRenderingOptions | undefined;
  readonly convert?: NodeConverterDefaults | undefined;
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
  close(): Promise<void>;
}

/**
 * Resource-owning implementation returned by {@link createNodeConverter}.
 * Exported from this module for tests, but not from the package entrypoint.
 */
export class ManagedNodeConverter implements NodeConverter {
  private readonly converter: SlackMarkConverter;
  private readonly runtime: RenderRuntime;
  private readonly idleResolvers: Array<() => void>;
  private activeConversions: number;
  private closePromise: Promise<void> | undefined;
  private closing: boolean;

  constructor(converter: SlackMarkConverter, runtime: RenderRuntime) {
    this.converter = converter;
    this.runtime = runtime;
    this.idleResolvers = [];
    this.activeConversions = 0;
    this.closePromise = undefined;
    this.closing = false;
  }

  convert(markdown: string, options?: NodeConvertOptions): Promise<ConversionResult> {
    return this.runConversion(() => {
      validateNodeConvertOptions(options);
      return this.converter.convert(markdown, options);
    });
  }

  convertToMessages(
    markdown: string,
    options?: NodeConvertOptions,
  ): Promise<ConversionMessagesResult> {
    return this.runConversion(() => {
      validateNodeConvertOptions(options);
      return this.converter.convertToMessages(markdown, options);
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
export function createNodeConverter(options: CreateNodeConverterOptions): NodeConverter {
  try {
    validateNodeOptions(options);
    const launcher = new PuppeteerBrowserLauncher();
    const runtime = new PuppeteerRenderRuntime({
      launcher,
      launchOptions: options.render?.launchOptions,
      concurrency: options.render?.concurrency,
      maxQueueSize: options.render?.maxQueueSize,
      timeoutMs: options.render?.timeoutMs,
      networkPolicy: options.render?.networkPolicy ?? NetworkPolicy.Deny,
    });
    const assets = new LocalKatexAssetLoader();
    const renderers = [
      new MermaidCliRenderer({
        ...options.render?.mermaid,
        runtime,
      }),
      new KatexRenderer({
        ...options.render?.math,
        runtime,
        assets,
      }),
    ];
    const uploader = new FetchSlackUploader({
      ...(options.channelId === undefined ? {} : { channelId: options.channelId }),
      token: options.slackToken,
    });
    const converter = createConverter({
      ...options.convert,
      enableMath: options.convert?.enableMath ?? true,
      renderers,
      uploader,
    });
    return new ManagedNodeConverter(converter, runtime);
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
  if (options.slackToken.trim().length === 0) {
    throw new TypeError("slackToken must not be empty");
  }
  if (options.slackToken !== options.slackToken.trim()) {
    throw new TypeError("slackToken must not include leading or trailing whitespace");
  }
  if (options.channelId !== undefined && options.channelId.trim().length === 0) {
    throw new TypeError("channelId must not be empty");
  }
  if (options.channelId !== undefined && options.channelId !== options.channelId.trim()) {
    throw new TypeError("channelId must not include leading or trailing whitespace");
  }
}

function validateNodeConvertOptions(options: unknown): void {
  if (options === undefined) {
    return;
  }
  if (typeof options !== "object" || options === null) {
    throw new ConfigurationError("Node conversion options must be an object");
  }
  if ("renderers" in options || "uploader" in options) {
    throw new ConfigurationError(
      "NodeConverter owns renderers and uploader; configure custom collaborators with slackmark.createConverter()",
    );
  }
}
