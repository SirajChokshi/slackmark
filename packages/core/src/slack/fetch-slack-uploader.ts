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
  ConfigurationError,
  OperationAbortedError,
  OperationDeadlineExceededError,
  OperationErrorCode,
  attachReceipts,
  isOperationError,
  type OperationError,
} from "../errors.js";

import {
  SlackUploadError,
  SlackUploadStage,
  isSlackUploadError,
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

interface ResolvedFetchSlackUploaderOptions {
  readonly token: string;
  readonly fetcher: SlackFetch;
  readonly channelId: string | undefined;
  readonly requestTimeoutMs: number;
  readonly waitForProcessing: boolean;
  readonly pollIntervalMs: number;
  readonly pollMaxAttempts: number;
  readonly pollTimeoutMs: number;
  readonly sleep: SlackUploadSleep;
  readonly clock: SlackUploadClock;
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
    const resolved = resolveUploaderOptions(options);
    this.token = resolved.token;
    this.fetcher = resolved.fetcher;
    this.channelId = resolved.channelId;
    this.requestTimeoutMs = resolved.requestTimeoutMs;
    this.waitForProcessing = resolved.waitForProcessing;
    this.pollIntervalMs = resolved.pollIntervalMs;
    this.pollMaxAttempts = resolved.pollMaxAttempts;
    this.pollTimeoutMs = resolved.pollTimeoutMs;
    this.sleep = resolved.sleep;
    this.clock = resolved.clock;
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
          if (isOperationError(error)) {
            throw attachReceipts(error, [receipt]);
          }
          if (isSlackUploadError(error)) {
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
      if (isSlackUploadError(error)) {
        throw withReceipt(error, receipt);
      }
      if (isOperationError(error)) {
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
    const pollDeadlineMs = startedAt + this.pollTimeoutMs;
    const pollOwnsDeadline =
      control.deadlineMs === undefined || pollDeadlineMs < control.deadlineMs;
    const pollContext: OperationContext = {
      signal: control.signal,
      deadlineMs: Math.min(control.deadlineMs ?? Number.POSITIVE_INFINITY, pollDeadlineMs),
    };

    for (let attempt = 1; attempt <= this.pollMaxAttempts; attempt += 1) {
      if (this.clock() >= pollDeadlineMs) {
        throw processingTimeout(receipt, attempt - 1);
      }
      let payload: Record<string, unknown>;
      try {
        payload = await this.callSlackApi(
          "files.info",
          encodeForm([["file", fileId]]),
          SlackUploadStage.FileInfo,
          pollContext,
        );
      } catch (error) {
        if (pollOwnsDeadline && isOperationDeadline(error)) {
          throw processingTimeout(receipt, attempt);
        }
        throw error;
      }
      if (isProcessedImageFile(payload["file"])) {
        return;
      }

      if (attempt === this.pollMaxAttempts || this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(receipt, attempt);
      }

      try {
        await controlledSleep(
          this.sleep,
          Math.min(this.pollIntervalMs, Math.max(0, pollDeadlineMs - this.clock())),
          pollContext,
          this.clock,
        );
      } catch (error) {
        if (pollOwnsDeadline && isOperationDeadline(error)) {
          throw processingTimeout(receipt, attempt);
        }
        throw error;
      }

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

function resolveUploaderOptions(
  options: FetchSlackUploaderOptions,
): ResolvedFetchSlackUploaderOptions {
  assertKnownPlainObject(
    options,
    ["token", "fetch", "channelId", "requestTimeoutMs", "waitForProcessing", "poll"],
    "FetchSlackUploader options",
  );
  let token: unknown;
  let fetcher: unknown;
  let channelId: unknown;
  let requestTimeoutMs: unknown;
  let waitForProcessing: unknown;
  let poll: unknown;
  try {
    token = Reflect.get(options, "token");
    fetcher = Reflect.get(options, "fetch");
    channelId = Reflect.get(options, "channelId");
    requestTimeoutMs = Reflect.get(options, "requestTimeoutMs");
    waitForProcessing = Reflect.get(options, "waitForProcessing");
    poll = Reflect.get(options, "poll");
  } catch (cause) {
    throw invalidUploaderOptions("Uploader options could not be read", cause);
  }
  if (typeof token !== "string" || token.length === 0 || token !== token.trim()) {
    throw invalidUploaderOptions("token must be a nonempty trimmed string");
  }
  if (
    channelId !== undefined &&
    (typeof channelId !== "string" || channelId.length === 0 || channelId !== channelId.trim())
  ) {
    throw invalidUploaderOptions("channelId must be a nonempty trimmed string");
  }
  if (fetcher !== undefined && typeof fetcher !== "function") {
    throw invalidUploaderOptions("fetch must be a function");
  }
  if (
    requestTimeoutMs !== undefined &&
    (typeof requestTimeoutMs !== "number" ||
      !Number.isFinite(requestTimeoutMs) ||
      requestTimeoutMs <= 0)
  ) {
    throw invalidUploaderOptions("requestTimeoutMs must be positive");
  }
  if (waitForProcessing !== undefined && typeof waitForProcessing !== "boolean") {
    throw invalidUploaderOptions("waitForProcessing must be boolean");
  }

  const resolvedPoll = resolvePollOptions(poll);
  return {
    token,
    fetcher: (fetcher as SlackFetch | undefined) ?? defaultFetch,
    channelId: channelId as string | undefined,
    requestTimeoutMs: (requestTimeoutMs as number | undefined) ?? DEFAULT_REQUEST_TIMEOUT_MS,
    waitForProcessing: (waitForProcessing as boolean | undefined) ?? false,
    pollIntervalMs: resolvedPoll.intervalMs,
    pollMaxAttempts: resolvedPoll.maxAttempts,
    pollTimeoutMs: resolvedPoll.timeoutMs,
    sleep: resolvedPoll.sleep,
    clock: resolvedPoll.clock,
  };
}

function resolvePollOptions(poll: unknown): {
  readonly intervalMs: number;
  readonly maxAttempts: number;
  readonly timeoutMs: number;
  readonly sleep: SlackUploadSleep;
  readonly clock: SlackUploadClock;
} {
  if (poll === undefined) {
    return {
      intervalMs: DEFAULT_POLL_INTERVAL_MS,
      maxAttempts: DEFAULT_POLL_MAX_ATTEMPTS,
      timeoutMs: DEFAULT_POLL_TIMEOUT_MS,
      sleep: defaultSleep,
      clock: defaultClock,
    };
  }
  assertKnownPlainObject(
    poll,
    ["intervalMs", "maxAttempts", "timeoutMs", "sleep", "clock"],
    "poll options",
  );
  let intervalMs: unknown;
  let maxAttempts: unknown;
  let timeoutMs: unknown;
  let sleep: unknown;
  let clock: unknown;
  try {
    intervalMs = Reflect.get(poll, "intervalMs");
    maxAttempts = Reflect.get(poll, "maxAttempts");
    timeoutMs = Reflect.get(poll, "timeoutMs");
    sleep = Reflect.get(poll, "sleep");
    clock = Reflect.get(poll, "clock");
  } catch (cause) {
    throw invalidUploaderOptions("poll options could not be read", cause);
  }
  const resolvedInterval = (intervalMs as number | undefined) ?? DEFAULT_POLL_INTERVAL_MS;
  const resolvedAttempts = (maxAttempts as number | undefined) ?? DEFAULT_POLL_MAX_ATTEMPTS;
  const resolvedTimeout = (timeoutMs as number | undefined) ?? DEFAULT_POLL_TIMEOUT_MS;
  if (!Number.isInteger(resolvedInterval) || resolvedInterval < 0) {
    throw invalidUploaderOptions("poll.intervalMs must be a non-negative integer");
  }
  if (!Number.isInteger(resolvedAttempts) || resolvedAttempts <= 0) {
    throw invalidUploaderOptions("poll.maxAttempts must be a positive integer");
  }
  if (!Number.isFinite(resolvedTimeout) || resolvedTimeout <= 0) {
    throw invalidUploaderOptions("poll.timeoutMs must be positive");
  }
  if (sleep !== undefined && typeof sleep !== "function") {
    throw invalidUploaderOptions("poll.sleep must be a function");
  }
  if (clock !== undefined && typeof clock !== "function") {
    throw invalidUploaderOptions("poll.clock must be a function");
  }
  return {
    intervalMs: resolvedInterval,
    maxAttempts: resolvedAttempts,
    timeoutMs: resolvedTimeout,
    sleep: (sleep as SlackUploadSleep | undefined) ?? defaultSleep,
    clock: (clock as SlackUploadClock | undefined) ?? defaultClock,
  };
}

function assertKnownPlainObject(
  value: unknown,
  allowed: ReadonlyArray<string>,
  label: string,
): asserts value is object {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalidUploaderOptions(`${label} must be a plain object`);
  }
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  try {
    prototype = Object.getPrototypeOf(value);
    keys = Object.keys(value);
  } catch (cause) {
    throw invalidUploaderOptions(`${label} could not be inspected`, cause);
  }
  if (prototype !== Object.prototype && prototype !== null) {
    throw invalidUploaderOptions(`${label} must be a plain object`);
  }
  const allowedKeys = new Set(allowed);
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      throw invalidUploaderOptions(`Unknown ${label} key: ${key}`);
    }
  }
}

function invalidUploaderOptions(message: string, cause?: unknown): ConfigurationError {
  return new ConfigurationError(message, {
    code: "invalid_slack_uploader_options",
    stage: "configuration",
    cause,
  });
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

/**
 * Subclass identity is as bundle-sensitive as the base class, so discriminate on `code`.
 */
function isOperationDeadline(error: unknown): boolean {
  return isOperationError(error) && error.code === OperationErrorCode.DeadlineExceeded;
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
