import {
  createConverter,
  type ConversionMessagesResult,
  type ConversionResult,
  type ConvertOptions,
  type CreateConverterOptions,
  type SlackMarkConverter,
} from "slackmark";
import { FetchSlackUploader, type FetchSlackUploaderOptions } from "slackmark/slack";
import type { LaunchOptions } from "puppeteer";

import { KatexRenderer } from "./katex-renderer.js";
import type { KatexRendererOptions } from "./katex-renderer.js";
import { LocalKatexAssetLoader } from "./katex-assets.js";
import { MermaidCliRenderer } from "./mermaid-cli-renderer.js";
import type { MermaidCliRendererOptions } from "./mermaid-cli-renderer.js";
import {
  NetworkPolicy,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
} from "./puppeteer-render-runtime.js";
import type { NetworkPolicy as NetworkPolicyName } from "./puppeteer-render-runtime.js";

export type NodeConverterDefaults = Omit<CreateConverterOptions, "renderers" | "uploader">;
export type NodeConvertOptions = Omit<ConvertOptions, "renderers" | "uploader">;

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
  readonly upload?: Omit<FetchSlackUploaderOptions, "token"> | undefined;
  readonly render?: NodeRenderingOptions | undefined;
  readonly convert?: NodeConverterDefaults | undefined;
}

/**
 * Reusable converter and owner of its shared Chromium runtime.
 */
export class NodeConverter implements AsyncDisposable {
  private readonly converter: SlackMarkConverter;
  private readonly runtime: PuppeteerRenderRuntime;

  constructor(converter: SlackMarkConverter, runtime: PuppeteerRenderRuntime) {
    this.converter = converter;
    this.runtime = runtime;
  }

  convert(markdown: string, options?: NodeConvertOptions): Promise<ConversionResult> {
    return this.converter.convert(markdown, options);
  }

  convertToMessages(
    markdown: string,
    options?: NodeConvertOptions,
  ): Promise<ConversionMessagesResult> {
    return this.converter.convertToMessages(markdown, options);
  }

  close(): Promise<void> {
    return this.runtime.close();
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.close();
  }
}

/**
 * Compose local Mermaid/KaTeX renderers, Slack upload, and core conversion.
 */
export function createNodeConverter(options: CreateNodeConverterOptions): NodeConverter {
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
      runtime,
      ...options.render?.mermaid,
    }),
    new KatexRenderer({
      runtime,
      assets,
      ...options.render?.math,
    }),
  ];
  const uploader = new FetchSlackUploader({
    token: options.slackToken,
    ...options.upload,
  });
  const converter = createConverter({
    ...options.convert,
    enableMath: options.convert?.enableMath ?? true,
    renderers,
    uploader,
  });
  return new NodeConverter(converter, runtime);
}
