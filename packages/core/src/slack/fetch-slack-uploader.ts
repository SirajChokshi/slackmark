import type { BytesImage, SlackUploader } from "../types.js";

import {
  SlackUploadError,
  SlackUploadStage,
  type SlackUploadStage as SlackUploadStageType,
} from "./slack-upload-error.js";

const SLACK_API_BASE_URL = "https://slack.com/api";
const DEFAULT_POLL_INTERVAL_MS = 250;
const DEFAULT_POLL_MAX_ATTEMPTS = 20;
const DEFAULT_POLL_TIMEOUT_MS = 30_000;

export interface SlackFetchRequestInit {
  readonly method: "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | Uint8Array;
}

export interface SlackFetchResponse {
  readonly ok: boolean;
  readonly status: number;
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
  private readonly pollIntervalMs: number;
  private readonly pollMaxAttempts: number;
  private readonly pollTimeoutMs: number;
  private readonly sleep: SlackUploadSleep;
  private readonly clock: SlackUploadClock;

  constructor(options: FetchSlackUploaderOptions) {
    this.token = options.token;
    this.fetcher = options.fetch ?? defaultFetch;
    this.channelId = options.channelId;
    this.pollIntervalMs = options.poll?.intervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.pollMaxAttempts = options.poll?.maxAttempts ?? DEFAULT_POLL_MAX_ATTEMPTS;
    this.pollTimeoutMs = options.poll?.timeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
    this.sleep = options.poll?.sleep ?? defaultSleep;
    this.clock = options.poll?.clock ?? defaultClock;

    validateOptions({
      token: this.token,
      pollIntervalMs: this.pollIntervalMs,
      pollMaxAttempts: this.pollMaxAttempts,
      pollTimeoutMs: this.pollTimeoutMs,
    });
  }

  async upload(img: BytesImage): Promise<{ readonly fileId: string }> {
    const target = await this.getUploadTarget(img);
    await this.uploadBytes(target, img);
    await this.completeUpload(target.fileId, img.filename);
    await this.waitUntilProcessed(target.fileId);
    return { fileId: target.fileId };
  }

  private async getUploadTarget(img: BytesImage): Promise<UploadTarget> {
    const payload = await this.callSlackApi(
      "files.getUploadURLExternal",
      encodeForm([
        ["filename", img.filename],
        ["length", String(img.data.byteLength)],
      ]),
      SlackUploadStage.GetUploadUrl,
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

  private async uploadBytes(target: UploadTarget, img: BytesImage): Promise<void> {
    let response: SlackFetchResponse;
    try {
      response = await this.fetcher(target.uploadUrl, {
        method: "POST",
        headers: { "content-type": img.mimeType },
        body: img.data,
      });
    } catch (cause) {
      throw new SlackUploadError("Uploading bytes to Slack failed", {
        stage: SlackUploadStage.UploadBytes,
        code: "fetch_failed",
        cause,
      });
    }
    if (!response.ok) {
      throw new SlackUploadError(`Slack upload URL returned HTTP ${String(response.status)}`, {
        stage: SlackUploadStage.UploadBytes,
        status: response.status,
        code: `http_${String(response.status)}`,
      });
    }
  }

  private async completeUpload(fileId: string, filename: string): Promise<void> {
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
    );
  }

  private async waitUntilProcessed(fileId: string): Promise<void> {
    const startedAt = this.clock();

    for (let attempt = 1; attempt <= this.pollMaxAttempts; attempt += 1) {
      const payload = await this.callSlackApi(
        "files.info",
        encodeForm([["file", fileId]]),
        SlackUploadStage.FileInfo,
      );
      if (isProcessedImageFile(payload["file"])) {
        return;
      }

      if (attempt === this.pollMaxAttempts || this.clock() - startedAt >= this.pollTimeoutMs) {
        throw processingTimeout(fileId, attempt);
      }

      try {
        await this.sleep(this.pollIntervalMs);
      } catch (cause) {
        throw new SlackUploadError("Slack file-processing poll sleep failed", {
          stage: SlackUploadStage.ProcessingTimeout,
          code: "sleep_failed",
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
  ): Promise<Record<string, unknown>> {
    let response: SlackFetchResponse;
    try {
      response = await this.fetcher(`${SLACK_API_BASE_URL}/${method}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body,
      });
    } catch (cause) {
      throw new SlackUploadError(`${method} request failed`, {
        stage,
        code: "fetch_failed",
        cause,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (cause) {
      throw new SlackUploadError(`${method} returned invalid JSON`, {
        stage,
        status: response.status,
        code: "invalid_json",
        cause,
      });
    }

    const slackCode = getSlackErrorCode(payload);
    if (!response.ok || !isRecord(payload) || payload["ok"] !== true) {
      throw new SlackUploadError(`${method} was rejected by Slack`, {
        stage,
        status: response.status,
        code: slackCode ?? (response.ok ? "invalid_response" : `http_${String(response.status)}`),
      });
    }
    return payload;
  }
}

function validateOptions(uploader: {
  readonly token: string;
  readonly pollIntervalMs: number;
  readonly pollMaxAttempts: number;
  readonly pollTimeoutMs: number;
}): void {
  if (uploader.token.length === 0) {
    throw new TypeError("token must not be empty");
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
    `Slack file ${fileId} was not processed after ${String(attempts)} polls`,
    {
      stage: SlackUploadStage.ProcessingTimeout,
      code: "processing_timeout",
    },
  );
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
