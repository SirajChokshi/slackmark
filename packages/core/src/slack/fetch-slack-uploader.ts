import type { BytesImage, OperationContext, SlackUploader, SlackUploadOutcome } from "../types.js";

import {
  SlackUploadError,
  SlackUploadStage,
  type SlackUploadStage as SlackUploadStageType,
} from "./slack-upload-error.js";

const SLACK_API_BASE_URL = "https://slack.com/api";
const DEFAULT_POLL_INTERVAL_MS = 250;
const DEFAULT_POLL_MAX_ATTEMPTS = 20;
const DEFAULT_POLL_TIMEOUT_MS = 30_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

export interface SlackFetchRequestInit {
  readonly method: "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | Uint8Array;
  readonly signal?: AbortSignal;
}

export interface SlackFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export type SlackFetch = (
  input: string,
  init: SlackFetchRequestInit,
) => Promise<SlackFetchResponse>;

export type SlackUploadSleep = (milliseconds: number) => Promise<void>;
export type SlackUploadClock = () => number;

export interface SlackUploadPollOptions {
  readonly intervalMs?: number;
  readonly maxAttempts?: number;
  readonly timeoutMs?: number;
  readonly sleep?: SlackUploadSleep;
  readonly clock?: SlackUploadClock;
}

export interface FetchSlackUploaderOptions {
  readonly token: string;
  readonly fetch?: SlackFetch;
  readonly channelId?: string;
  readonly requestTimeoutMs?: number;
  readonly waitForProcessing?: boolean;
  readonly poll?: SlackUploadPollOptions;
}

interface UploadTarget {
  readonly uploadUrl: string;
  readonly fileId: string;
}

/**
 * Web-standard implementation of Slack's external file-upload flow.
 *
 * @see https://docs.slack.dev/messaging/working-with-files
 */
export class FetchSlackUploader implements SlackUploader {
  private readonly token: string;
  private readonly fetcher: SlackFetch;
  private readonly channelId: string | undefined;
  private readonly requestTimeoutMs: number;
  private readonly waitForProcessing: boolean;
  private readonly pollIntervalMs: number;
  private readonly pollMaxAttempts: number;
  private readonly pollTimeoutMs: number;
  private readonly sleep: SlackUploadSleep;
  private readonly clock: SlackUploadClock;

  constructor(options: FetchSlackUploaderOptions) {
    this.token = options.token;
    this.fetcher = options.fetch ?? defaultFetch;
    this.channelId = options.channelId;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.waitForProcessing = options.waitForProcessing ?? false;
    this.pollIntervalMs = options.poll?.intervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.pollMaxAttempts = options.poll?.maxAttempts ?? DEFAULT_POLL_MAX_ATTEMPTS;
    this.pollTimeoutMs = options.poll?.timeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
    this.sleep = options.poll?.sleep ?? defaultSleep;
    this.clock = options.poll?.clock ?? defaultClock;

    validateOptions({
      token: this.token,
      requestTimeoutMs: this.requestTimeoutMs,
      pollIntervalMs: this.pollIntervalMs,
      pollMaxAttempts: this.pollMaxAttempts,
      pollTimeoutMs: this.pollTimeoutMs,
    });
  }

  async upload(
    img: BytesImage,
    context: OperationContext = {},
  ): Promise<{ readonly fileId: string; readonly outcome: SlackUploadOutcome }> {
    let outcome = uploadOutcome();
    try {
      const target = await this.getUploadTarget(img, context);
      outcome = uploadOutcome(target.fileId, true, false, false, false);
      await this.uploadBytes(target, img, context);
      outcome = uploadOutcome(target.fileId, true, true, false, false);
      await this.completeUpload(target.fileId, img.filename, context);
      outcome = uploadOutcome(target.fileId, true, true, true, this.channelId !== undefined);
      if (this.waitForProcessing) {
        await this.waitUntilProcessed(target.fileId, context);
      }
      return {
        fileId: target.fileId,
        outcome: { ...outcome, retryMayDuplicate: false },
      };
    } catch (error) {
      if (error instanceof SlackUploadError) {
        throw withOutcome(error, {
          ...outcome,
          retryMayDuplicate: outcome.allocated,
        });
      }
      throw error;
    }
  }

  private async getUploadTarget(img: BytesImage, context: OperationContext): Promise<UploadTarget> {
    const payload = await this.callSlackApi(
      "files.getUploadURLExternal",
      encodeForm([
        ["filename", img.filename],
        ["length", String(img.data.byteLength)],
      ]),
      SlackUploadStage.GetUploadUrl,
      context,
    );
    const uploadUrl = payload["upload_url"];
    const fileId = payload["file_id"];
    if (!isNonEmptyString(uploadUrl) || !isNonEmptyString(fileId)) {
      throw new SlackUploadError("files.getUploadURLExternal returned no upload_url or file_id", {
        stage: SlackUploadStage.GetUploadUrl,
        code: "invalid_response",
      });
    }
    return { uploadUrl, fileId };
  }

  private async uploadBytes(
    target: UploadTarget,
    img: BytesImage,
    context: OperationContext,
  ): Promise<void> {
    const stageSignal = createStageSignal(context, this.requestTimeoutMs, this.clock);
    let response: SlackFetchResponse;
    try {
      response = await this.fetcher(target.uploadUrl, {
        method: "POST",
        headers: { "content-type": img.mimeType },
        body: img.data,
        signal: stageSignal.signal,
      });
    } catch (cause) {
      throw new SlackUploadError("Slack byte upload failed", {
        stage: SlackUploadStage.UploadBytes,
        code: stageSignal.code(),
        cause,
      });
    } finally {
      stageSignal.cleanup();
    }
    if (!response.ok) {
      throw new SlackUploadError("Slack byte upload was rejected", {
        stage: SlackUploadStage.UploadBytes,
        status: response.status,
        code: `http_${String(response.status)}`,
        retryAfterMs: retryAfterMs(response),
      });
    }
  }

  private async completeUpload(
    fileId: string,
    filename: string,
    context: OperationContext,
  ): Promise<void> {
    const fields: Array<readonly [string, string]> = [
      [
        "files",
        JSON.stringify([
          {
            id: fileId,
            title: filename,
          },
        ]),
      ],
    ];
    if (this.channelId !== undefined) {
      fields.push(["channel_id", this.channelId]);
    }
    await this.callSlackApi(
      "files.completeUploadExternal",
      encodeForm(fields),
      SlackUploadStage.CompleteUpload,
      context,
    );
  }

  private async waitUntilProcessed(fileId: string, context: OperationContext): Promise<void> {
    const startedAt = this.clock();

    for (let attempt = 1; attempt <= this.pollMaxAttempts; attempt += 1) {
      const payload = await this.callSlackApi(
        "files.info",
        encodeForm([["file", fileId]]),
        SlackUploadStage.FileInfo,
        context,
      );
      if (isProcessedImageFile(payload["file"])) {
        return;
      }

      if (attempt === this.pollMaxAttempts || this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(fileId, attempt);
      }

      try {
        await abortableSleep(this.sleep, this.pollIntervalMs, context.signal);
      } catch (cause) {
        throw new SlackUploadError("Slack file-processing poll sleep failed", {
          stage: SlackUploadStage.ProcessingTimeout,
          code: context.signal?.aborted === true ? "aborted" : "sleep_failed",
          cause,
        });
      }

      if (this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(fileId, attempt);
      }
    }
  }

  private async callSlackApi(
    method: string,
    body: string,
    stage: SlackUploadStageType,
    context: OperationContext,
  ): Promise<Record<string, unknown>> {
    const stageSignal = createStageSignal(context, this.requestTimeoutMs, this.clock);
    let response: SlackFetchResponse;
    try {
      response = await this.fetcher(`${SLACK_API_BASE_URL}/${method}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body,
        signal: stageSignal.signal,
      });
    } catch (cause) {
      stageSignal.cleanup();
      throw new SlackUploadError("Slack API request failed", {
        stage,
        code: stageSignal.code(),
        cause,
      });
    }

    let payload: unknown;
    try {
      payload = await raceWithSignal(response.json(), stageSignal.signal);
    } catch (cause) {
      const signalCode = stageSignal.code();
      throw new SlackUploadError("Slack API returned invalid JSON", {
        stage,
        status: response.status,
        code: signalCode === "fetch_failed" ? "invalid_json" : signalCode,
        cause,
      });
    } finally {
      stageSignal.cleanup();
    }

    const slackCode = getSlackErrorCode(payload);
    if (!response.ok || !isRecord(payload) || payload["ok"] !== true) {
      throw new SlackUploadError("Slack API rejected the request", {
        stage,
        status: response.status,
        code: slackCode ?? (response.ok ? "invalid_response" : `http_${String(response.status)}`),
        retryAfterMs: retryAfterMs(response),
      });
    }
    return payload;
  }
}

function validateOptions(uploader: {
  readonly token: string;
  readonly requestTimeoutMs: number;
  readonly pollIntervalMs: number;
  readonly pollMaxAttempts: number;
  readonly pollTimeoutMs: number;
}): void {
  if (uploader.token.length === 0) {
    throw new TypeError("token must not be empty");
  }
  if (!Number.isFinite(uploader.requestTimeoutMs) || uploader.requestTimeoutMs <= 0) {
    throw new RangeError("requestTimeoutMs must be positive");
  }
  if (!Number.isInteger(uploader.pollIntervalMs) || uploader.pollIntervalMs < 0) {
    throw new RangeError("poll.intervalMs must be a non-negative integer");
  }
  if (!Number.isInteger(uploader.pollMaxAttempts) || uploader.pollMaxAttempts <= 0) {
    throw new RangeError("poll.maxAttempts must be a positive integer");
  }
  if (!Number.isFinite(uploader.pollTimeoutMs) || uploader.pollTimeoutMs <= 0) {
    throw new RangeError("poll.timeoutMs must be positive");
  }
}

function encodeForm(fields: ReadonlyArray<readonly [string, string]>): string {
  return fields
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join("&");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isProcessedImageFile(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value["mimetype"]) &&
    isNonEmptyString(value["filetype"]) &&
    isPositiveNumber(value["original_w"]) &&
    isPositiveNumber(value["original_h"])
  );
}

function getSlackErrorCode(payload: unknown): string | undefined {
  if (!isRecord(payload)) {
    return undefined;
  }
  const error = payload["error"];
  return typeof error === "string" ? error : undefined;
}

function processingTimeout(fileId: string, attempts: number): SlackUploadError {
  return new SlackUploadError(
    `Slack file processing did not complete after ${String(attempts)} polls`,
    {
      stage: SlackUploadStage.ProcessingTimeout,
      code: "processing_timeout",
      outcome: uploadOutcome(fileId, true, true, true, false),
    },
  );
}

interface StageSignal {
  readonly signal: AbortSignal;
  cleanup(): void;
  code(): "aborted" | "request_timeout" | "fetch_failed";
}

function createStageSignal(
  context: OperationContext,
  requestTimeoutMs: number,
  clock: SlackUploadClock,
): StageSignal {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = (): void => {
    controller.abort(context.signal?.reason);
  };
  if (context.signal?.aborted === true) {
    abortFromCaller();
  } else {
    context.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  const stageDeadline = Math.min(
    clock() + requestTimeoutMs,
    context.deadline ?? Number.POSITIVE_INFINITY,
  );
  const remaining = Math.max(0, stageDeadline - clock());
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("Slack request deadline exceeded"));
  }, remaining);
  return {
    signal: controller.signal,
    cleanup: (): void => {
      clearTimeout(timeout);
      context.signal?.removeEventListener("abort", abortFromCaller);
    },
    code: (): "aborted" | "request_timeout" | "fetch_failed" => {
      if (timedOut) {
        return "request_timeout";
      }
      return context.signal?.aborted === true ? "aborted" : "fetch_failed";
    },
  };
}

function abortableSleep(
  sleep: SlackUploadSleep,
  milliseconds: number,
  signal: AbortSignal | undefined,
): Promise<void> {
  if (signal === undefined) {
    return sleep(milliseconds);
  }
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    void sleep(milliseconds).then(
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
        return undefined;
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
        return undefined;
      },
    );
  });
}

function raceWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    void promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
        return undefined;
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
        return undefined;
      },
    );
  });
}

function uploadOutcome(
  fileId?: string,
  allocated = false,
  bytesAccepted = false,
  completed = false,
  shared = false,
): SlackUploadOutcome {
  return Object.freeze({
    fileId,
    allocated,
    bytesAccepted,
    completed,
    shared,
    retryMayDuplicate: allocated,
  });
}

function withOutcome(error: SlackUploadError, outcome: SlackUploadOutcome): SlackUploadError {
  return new SlackUploadError(error.message, {
    stage: error.stage,
    status: error.status,
    code: error.code,
    retryable: error.retryable,
    retryAfterMs: error.retryAfterMs,
    outcome,
    cause: error.cause,
  });
}

function retryAfterMs(response: SlackFetchResponse): number | undefined {
  const raw = response.headers?.get("retry-after");
  if (raw === undefined || raw === null) {
    return undefined;
  }
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1_000 : undefined;
}

function defaultFetch(input: string, init: SlackFetchRequestInit): Promise<SlackFetchResponse> {
  return globalThis.fetch(input, init);
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function defaultClock(): number {
  return Date.now();
}
