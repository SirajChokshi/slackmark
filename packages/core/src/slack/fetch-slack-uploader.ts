import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
} from "../types.js";
import {
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationError,
  attachReceipts,
} from "../errors.js";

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
    context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    let receipt = slackReceipt({
      phase: UploadPhase.Requested,
      processing: UploadProcessing.NotRequested,
      retrySafety: RetrySafety.Safe,
    });
    try {
      const target = await this.getUploadTarget(img, context);
      receipt = slackReceipt({
        phase: UploadPhase.Allocated,
        fileId: target.fileId,
        processing: UploadProcessing.NotRequested,
        retrySafety: RetrySafety.MayDuplicate,
      });
      await this.uploadBytes(target, img, context);
      receipt = slackReceipt({
        phase: UploadPhase.Uploaded,
        fileId: target.fileId,
        processing: UploadProcessing.NotRequested,
        retrySafety: RetrySafety.MayDuplicate,
      });
      await this.completeUpload(target.fileId, img.filename, context);
      receipt = slackReceipt({
        phase: this.channelId === undefined ? UploadPhase.Completed : UploadPhase.Shared,
        fileId: target.fileId,
        shared: this.channelId !== undefined,
        processing: this.waitForProcessing
          ? UploadProcessing.Pending
          : UploadProcessing.NotRequested,
        retrySafety: RetrySafety.Never,
      });
      if (this.waitForProcessing) {
        try {
          await this.waitUntilProcessed(target.fileId, receipt, context);
          receipt = slackReceipt({
            ...receipt,
            processing: UploadProcessing.Verified,
          });
        } catch (error) {
          if (error instanceof OperationError) {
            throw attachReceipts(error, [receipt]);
          }
          if (error instanceof SlackUploadError) {
            receipt = slackReceipt({
              ...receipt,
              processing: UploadProcessing.Unverified,
              status: error.status,
              retryAfterMs: error.retryAfterMs,
              providerCode: error.code,
            });
          } else {
            receipt = slackReceipt({
              ...receipt,
              processing: UploadProcessing.Unverified,
              providerCode: "processing_failed",
            });
          }
        }
      }
      return { fileId: target.fileId, receipt };
    } catch (error) {
      if (error instanceof SlackUploadError) {
        throw withReceipt(error, receipt);
      }
      if (error instanceof OperationError) {
        throw attachReceipts(error, [receipt]);
      }
      throw error;
    }
  }

  private async getUploadTarget(img: BytesImage, control: OperationContext): Promise<UploadTarget> {
    const payload = await this.callSlackApi(
      "files.getUploadURLExternal",
      encodeForm([
        ["filename", img.filename],
        ["length", String(img.data.byteLength)],
      ]),
      SlackUploadStage.GetUploadUrl,
      control,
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
    control: OperationContext,
  ): Promise<void> {
    const stageSignal = createStageSignal(control, this.requestTimeoutMs, this.clock);
    let response: SlackFetchResponse;
    try {
      response = await this.fetcher(target.uploadUrl, {
        method: "POST",
        headers: { "content-type": img.mimeType },
        body: img.data,
        signal: stageSignal.signal,
      });
    } catch (cause) {
      const operationError = stageSignal.operationError(SlackUploadStage.UploadBytes, cause);
      if (operationError !== undefined) {
        throw operationError;
      }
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
    control: OperationContext,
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
      control,
    );
  }

  private async waitUntilProcessed(
    fileId: string,
    receipt: UploadReceipt,
    control: OperationContext,
  ): Promise<void> {
    const startedAt = this.clock();

    for (let attempt = 1; attempt <= this.pollMaxAttempts; attempt += 1) {
      const payload = await this.callSlackApi(
        "files.info",
        encodeForm([["file", fileId]]),
        SlackUploadStage.FileInfo,
        control,
      );
      if (isProcessedImageFile(payload["file"])) {
        return;
      }

      if (attempt === this.pollMaxAttempts || this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(receipt, attempt);
      }

      await controlledSleep(this.sleep, this.pollIntervalMs, control, this.clock);

      if (this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(receipt, attempt);
      }
    }
  }

  private async callSlackApi(
    method: string,
    body: string,
    stage: SlackUploadStageType,
    control: OperationContext,
  ): Promise<Record<string, unknown>> {
    const stageSignal = createStageSignal(control, this.requestTimeoutMs, this.clock);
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
      const operationError = stageSignal.operationError(stage, cause);
      stageSignal.cleanup();
      if (operationError !== undefined) {
        throw operationError;
      }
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
      const operationError = stageSignal.operationError(stage, cause);
      const signalCode = stageSignal.code();
      if (operationError !== undefined) {
        throw operationError;
      }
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

function processingTimeout(receipt: UploadReceipt, attempts: number): SlackUploadError {
  return new SlackUploadError(
    `Slack file processing did not complete after ${String(attempts)} polls`,
    {
      stage: SlackUploadStage.ProcessingTimeout,
      code: "processing_timeout",
      receipt: slackReceipt({
        ...receipt,
        processing: UploadProcessing.Unverified,
        providerCode: "processing_timeout",
      }),
    },
  );
}

interface StageSignal {
  readonly signal: AbortSignal;
  cleanup(): void;
  code(): "aborted" | "request_timeout" | "fetch_failed";
  operationError(stage: string, cause: unknown): OperationError | undefined;
}

function createStageSignal(
  control: OperationContext,
  requestTimeoutMs: number,
  clock: SlackUploadClock,
): StageSignal {
  const controller = new AbortController();
  let timeoutKind: "operation" | "request" | undefined;
  const abortFromCaller = (): void => {
    controller.abort(control.signal?.reason);
  };
  if (control.signal?.aborted === true) {
    abortFromCaller();
  } else {
    control.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }
  const requestDeadlineMs = clock() + requestTimeoutMs;
  const operationDeadlineMs = control.deadlineMs ?? Number.POSITIVE_INFINITY;
  const stageDeadline = Math.min(requestDeadlineMs, operationDeadlineMs);
  const remaining = Math.max(0, stageDeadline - clock());
  const timeout = setTimeout(() => {
    timeoutKind = operationDeadlineMs <= requestDeadlineMs ? "operation" : "request";
    controller.abort(new Error("Slack request deadline exceeded"));
  }, remaining);
  return {
    signal: controller.signal,
    cleanup: (): void => {
      clearTimeout(timeout);
      control.signal?.removeEventListener("abort", abortFromCaller);
    },
    code: (): "aborted" | "request_timeout" | "fetch_failed" => {
      if (timeoutKind !== undefined) {
        return "request_timeout";
      }
      return control.signal?.aborted === true ? "aborted" : "fetch_failed";
    },
    operationError: (stage: string, cause: unknown): OperationError | undefined => {
      if (control.signal?.aborted === true) {
        return new OperationAbortedError(stage, { cause });
      }
      if (timeoutKind === "operation") {
        return new OperationDeadlineExceededError(stage, { cause });
      }
      return undefined;
    },
  };
}

function controlledSleep(
  sleep: SlackUploadSleep,
  milliseconds: number,
  control: OperationContext,
  clock: SlackUploadClock,
): Promise<void> {
  if (control.signal?.aborted === true) {
    return Promise.reject(
      new OperationAbortedError(SlackUploadStage.ProcessingTimeout, {
        cause: control.signal.reason,
      }),
    );
  }
  if (control.deadlineMs !== undefined && clock() >= control.deadlineMs) {
    return Promise.reject(new OperationDeadlineExceededError(SlackUploadStage.ProcessingTimeout));
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      cleanup();
      reject(
        new OperationAbortedError(SlackUploadStage.ProcessingTimeout, {
          cause: control.signal?.reason,
        }),
      );
    };
    const onDeadline = (): void => {
      cleanup();
      reject(new OperationDeadlineExceededError(SlackUploadStage.ProcessingTimeout));
    };
    const deadlineTimer =
      control.deadlineMs === undefined
        ? undefined
        : setTimeout(onDeadline, Math.max(0, control.deadlineMs - clock()));
    const cleanup = (): void => {
      if (deadlineTimer !== undefined) {
        clearTimeout(deadlineTimer);
      }
      control.signal?.removeEventListener("abort", onAbort);
    };
    control.signal?.addEventListener("abort", onAbort, { once: true });
    void sleep(milliseconds).then(
      () => {
        cleanup();
        resolve();
        return undefined;
      },
      (error: unknown) => {
        cleanup();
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

function slackReceipt(options: {
  readonly phase: UploadReceipt["phase"];
  readonly fileId?: string | undefined;
  readonly shared?: boolean | undefined;
  readonly processing: UploadReceipt["processing"];
  readonly status?: number | undefined;
  readonly retryAfterMs?: number | undefined;
  readonly providerCode?: string | undefined;
  readonly retrySafety?: UploadReceipt["retrySafety"] | undefined;
}): UploadReceipt {
  return Object.freeze({
    kind: "upload",
    provider: "slack",
    phase: options.phase,
    fileId: options.fileId,
    shared: options.shared ?? false,
    processing: options.processing,
    status: options.status,
    retryAfterMs: options.retryAfterMs,
    providerCode: options.providerCode,
    retrySafety: options.retrySafety ?? RetrySafety.Never,
  });
}

function withReceipt(error: SlackUploadError, receipt: UploadReceipt): SlackUploadError {
  return new SlackUploadError(error.message, {
    stage: error.stage,
    status: error.status,
    code: error.code,
    retryable: error.retryable,
    retryAfterMs: error.retryAfterMs,
    receipt: slackReceipt({
      ...receipt,
      status: error.status,
      retryAfterMs: error.retryAfterMs,
      providerCode: error.code,
      retrySafety:
        receipt.phase === UploadPhase.Requested
          ? RetrySafety.Safe
          : receipt.phase === UploadPhase.Completed || receipt.phase === UploadPhase.Shared
            ? RetrySafety.Never
            : RetrySafety.MayDuplicate,
    }),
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
