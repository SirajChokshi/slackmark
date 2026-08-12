import { describe, expect, it } from "vitest";

import {
  FetchSlackUploader,
  SlackUploadStage,
  type SlackFetchRequestInit,
  type SlackFetchResponse,
} from "../../src/slack.js";
import type { BytesImage, OperationContext } from "../../src/types.js";

const GET_UPLOAD_URL = "https://slack.com/api/files.getUploadURLExternal";
const UPLOAD_URL = "https://uploads.slack.test/T123";
const COMPLETE_UPLOAD_URL = "https://slack.com/api/files.completeUploadExternal";
const FILE_INFO_URL = "https://slack.com/api/files.info";
const CONTEXT: OperationContext = { signal: undefined, deadlineMs: undefined };

describe("FetchSlackUploader", () => {
  it.each([
    null,
    new Date(),
    { token: "xoxb-test", unknown: true },
    { token: 42 },
    { token: " xoxb-test " },
    { token: "xoxb-test", channelId: 42 },
    { token: "xoxb-test", channelId: " C123 " },
    { token: "xoxb-test", waitForProcessing: "yes" },
    { token: "xoxb-test", fetch: "fetch" },
    { token: "xoxb-test", requestTimeoutMs: 0 },
    { token: "xoxb-test", poll: new Date() },
    { token: "xoxb-test", poll: { unknown: true } },
    { token: "xoxb-test", poll: { intervalMs: -1 } },
    { token: "xoxb-test", poll: { maxAttempts: 0 } },
    { token: "xoxb-test", poll: { timeoutMs: 0 } },
    { token: "xoxb-test", poll: { sleep: "sleep" } },
    { token: "xoxb-test", poll: { clock: "clock" } },
  ])("rejects malformed owned options", (options) => {
    expect(() => new FetchSlackUploader(options as never)).toThrow(
      expect.objectContaining({
        name: "ConfigurationError",
        code: "invalid_slack_uploader_options",
      }),
    );
  });

  it("normalizes throwing option getters to configuration errors", () => {
    const options = {
      get token(): never {
        throw new Error("token getter");
      },
    };
    expect(() => new FetchSlackUploader(options)).toThrow(
      expect.objectContaining({ code: "invalid_slack_uploader_options" }),
    );
  });

  it("uploads, completes, and polls until Slack processes the image", async () => {
    const fake = new FakeSlackFetch([
      slackResponse({
        ok: true,
        upload_url: UPLOAD_URL,
        file_id: "F123",
      }),
      rawResponse(200),
      slackResponse({ ok: true, files: [{ id: "F123" }] }),
      slackResponse({ ok: true, file: { id: "F123" } }),
      processedFileResponse("F123"),
    ]);
    const time = new FakeTime();
    const image = bytesImage();
    const uploader = new FetchSlackUploader({
      token: "xoxb-test-token",
      fetch: (input, init) => fake.request(input, init),
      channelId: "C123",
      waitForProcessing: true,
      poll: {
        intervalMs: 25,
        maxAttempts: 3,
        timeoutMs: 1_000,
        sleep: (milliseconds) => time.sleep(milliseconds),
        clock: () => time.now(),
      },
    });

    await expect(uploader.upload(image, CONTEXT)).resolves.toMatchObject({
      fileId: "F123",
      receipt: {
        phase: "shared",
        shared: true,
        processing: "verified",
        retrySafety: "never",
      },
    });
    expect(fake.calls.map((call) => call.input)).toEqual([
      GET_UPLOAD_URL,
      UPLOAD_URL,
      COMPLETE_UPLOAD_URL,
      FILE_INFO_URL,
      FILE_INFO_URL,
    ]);

    const getUpload = fake.calls[0];
    expect(getUpload?.init.headers["authorization"]).toBe("Bearer xoxb-test-token");
    expect(parseForm(getUpload?.init.body)).toEqual({
      filename: "diagram.png",
      length: "4",
    });

    const upload = fake.calls[1];
    expect(upload?.init.body).toBe(image.data);
    expect(upload?.init.headers).toEqual({ "content-type": "image/png" });

    const complete = parseForm(fake.calls[2]?.init.body);
    expect(JSON.parse(complete["files"] ?? "")).toEqual([{ id: "F123", title: "diagram.png" }]);
    expect(complete["channel_id"]).toBe("C123");
    expect(parseForm(fake.calls[3]?.init.body)).toEqual({ file: "F123" });
    expect(time.sleeps).toEqual([25]);
  });

  it("completes privately without files.info polling by default", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true, files: [{ id: "F123" }] }),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      fetch: (input, init) => fake.request(input, init),
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      fileId: "F123",
      receipt: {
        phase: "completed",
        shared: false,
        processing: "not-requested",
        retrySafety: "never",
      },
    });
    expect(fake.calls.map((call) => call.input)).toEqual([
      GET_UPLOAD_URL,
      UPLOAD_URL,
      COMPLETE_UPLOAD_URL,
    ]);
    expect(parseForm(fake.calls[2]?.init.body)["channel_id"]).toBeUndefined();
  });

  it("aborts a hung Slack stage at its request deadline", async () => {
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 5,
      fetch: (_input, init) =>
        new Promise<SlackFetchResponse>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).rejects.toMatchObject({
      stage: SlackUploadStage.GetUploadUrl,
      code: "request_timeout",
      retryable: true,
      receipt: {
        phase: "requested",
        retrySafety: "safe",
      },
    });
  });

  it("distinguishes caller abort from an absolute operation deadline", async () => {
    const fetch = (_input: string, init: SlackFetchRequestInit): Promise<SlackFetchResponse> =>
      new Promise<SlackFetchResponse>((_resolve, reject) => {
        const rejectAbort = (): void => {
          reject(new Error("aborted"));
        };
        if (init.signal?.aborted === true) {
          rejectAbort();
        } else {
          init.signal?.addEventListener("abort", rejectAbort, { once: true });
        }
      });
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 1_000,
      fetch,
    });
    const controller = new AbortController();
    controller.abort("private caller reason");

    await expect(
      uploader.upload(bytesImage(), {
        signal: controller.signal,
        deadlineMs: undefined,
      }),
    ).rejects.toMatchObject({
      name: "OperationAbortedError",
      code: "operation_aborted",
      stage: SlackUploadStage.GetUploadUrl,
    });
    await expect(
      uploader.upload(bytesImage(), {
        signal: undefined,
        deadlineMs: Date.now() + 5,
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
      stage: SlackUploadStage.GetUploadUrl,
    });
  });

  it("keeps completion JSON reads inside the stage deadline", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      neverJsonResponse(),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 5,
      fetch: (input, init) => fake.request(input, init),
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).rejects.toMatchObject({
      stage: SlackUploadStage.CompleteUpload,
      code: "request_timeout",
      retryable: true,
      receipt: {
        phase: "uploaded",
        retrySafety: "may-duplicate",
      },
    });
  });

  it("throws a typed get-upload-url error when Slack rejects allocation", async () => {
    const fake = new FakeSlackFetch([slackResponse({ ok: false, error: "invalid_auth" })]);
    const uploader = uploaderWith(fake);

    await expect(uploader.upload(bytesImage(), CONTEXT)).rejects.toMatchObject({
      name: "SlackUploadError",
      stage: SlackUploadStage.GetUploadUrl,
      status: 200,
      code: "invalid_auth",
      retryable: false,
      receipt: {
        phase: "requested",
        providerCode: "invalid_auth",
        retrySafety: "safe",
      },
    });
    expect(fake.calls).toHaveLength(1);
  });

  it("throws a typed upload-bytes error on a non-successful POST", async () => {
    const fake = new FakeSlackFetch([uploadTargetResponse(), rawResponse(503)]);
    const uploader = uploaderWith(fake);

    await expect(uploader.upload(bytesImage(), CONTEXT)).rejects.toMatchObject({
      stage: SlackUploadStage.UploadBytes,
      status: 503,
      code: "http_503",
      retryable: true,
      receipt: {
        fileId: "F123",
        phase: "allocated",
        retrySafety: "may-duplicate",
      },
    });
    expect(fake.calls).toHaveLength(2);
  });

  it("throws a typed complete-upload error", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: false, error: "channel_not_found" }),
    ]);
    const uploader = uploaderWith(fake);

    await expect(uploader.upload(bytesImage(), CONTEXT)).rejects.toMatchObject({
      stage: SlackUploadStage.CompleteUpload,
      code: "channel_not_found",
      retryable: false,
      receipt: {
        fileId: "F123",
        phase: "uploaded",
        retrySafety: "may-duplicate",
      },
    });
    expect(fake.calls).toHaveLength(3);
  });

  it.each([
    { channelId: undefined, phase: "completed", shared: false },
    { channelId: "C123", phase: "shared", shared: true },
  ] as const)(
    "returns $phase output with unverified processing when files.info fails",
    async ({ channelId, phase, shared }) => {
      const fake = new FakeSlackFetch([
        uploadTargetResponse(),
        rawResponse(200),
        slackResponse({ ok: true }),
        slackResponse({ ok: false, error: "missing_scope" }),
      ]);
      const uploader = new FetchSlackUploader({
        token: "xoxb-test",
        fetch: (input, init) => fake.request(input, init),
        ...(channelId === undefined ? {} : { channelId }),
        waitForProcessing: true,
        poll: {
          intervalMs: 0,
          maxAttempts: 2,
          timeoutMs: 1_000,
          sleep: async () => {},
          clock: () => 0,
        },
      });

      await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
        fileId: "F123",
        receipt: {
          fileId: "F123",
          phase,
          shared,
          processing: "unverified",
          providerCode: "missing_scope",
          retrySafety: "never",
        },
      });
      expect(fake.calls).toHaveLength(4);
    },
  );

  it("bounds files.info JSON reads without starting a replacement upload", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      neverJsonResponse(),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      fetch: (input, init) => fake.request(input, init),
      requestTimeoutMs: 5,
      waitForProcessing: true,
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      fileId: "F123",
      receipt: {
        phase: "completed",
        processing: "unverified",
        providerCode: "request_timeout",
        retrySafety: "never",
      },
    });
    expect(fake.calls.filter((call) => call.input === GET_UPLOAD_URL)).toHaveLength(1);
  });

  it("treats files.info file=false as not processed and keeps polling", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      slackResponse({ ok: true, file: false }),
      processedFileResponse("F123"),
    ]);
    const uploader = uploaderWith(fake);

    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      fileId: "F123",
      receipt: { processing: "verified" },
    });
    expect(fake.calls.filter((call) => call.input === FILE_INFO_URL)).toHaveLength(2);
  });

  it("bounds processing polls by maxAttempts", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      unprocessedFileResponse(),
      unprocessedFileResponse(),
    ]);
    const time = new FakeTime();
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      fetch: (input, init) => fake.request(input, init),
      waitForProcessing: true,
      poll: {
        intervalMs: 10,
        maxAttempts: 2,
        timeoutMs: 1_000,
        sleep: (milliseconds) => time.sleep(milliseconds),
        clock: () => time.now(),
      },
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      fileId: "F123",
      receipt: {
        phase: "completed",
        processing: "unverified",
        providerCode: "processing_timeout",
        retrySafety: "never",
      },
    });
    expect(fake.calls.filter((call) => call.input === FILE_INFO_URL)).toHaveLength(2);
    expect(time.sleeps).toEqual([10]);
  });

  it("uses the injected clock to enforce the processing timeout", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      unprocessedFileResponse(),
      unprocessedFileResponse(),
    ]);
    const time = new FakeTime();
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      fetch: (input, init) => fake.request(input, init),
      waitForProcessing: true,
      poll: {
        intervalMs: 10,
        maxAttempts: 10,
        timeoutMs: 15,
        sleep: (milliseconds) => time.sleep(milliseconds),
        clock: () => time.now(),
      },
    });

    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      receipt: {
        phase: "completed",
        processing: "unverified",
        providerCode: "processing_timeout",
      },
    });
    expect(fake.calls.filter((call) => call.input === FILE_INFO_URL)).toHaveLength(2);
    expect(time.sleeps).toEqual([10, 5]);
  });

  it("bounds a slow files.info request by the absolute poll deadline", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 1_000,
      waitForProcessing: true,
      poll: { timeoutMs: 10 },
      fetch: (input, init) => {
        if (input !== FILE_INFO_URL) {
          return fake.request(input, init);
        }
        return new Promise<SlackFetchResponse>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("poll request aborted")), {
            once: true,
          });
        });
      },
    });

    const startedAt = Date.now();
    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      receipt: {
        processing: "unverified",
        providerCode: "processing_timeout",
      },
    });
    expect(Date.now() - startedAt).toBeLessThan(100);
  });

  it("bounds a slow files.info body read by the absolute poll deadline", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      neverJsonResponse(),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 1_000,
      waitForProcessing: true,
      poll: { timeoutMs: 10 },
      fetch: (input, init) => fake.request(input, init),
    });

    const startedAt = Date.now();
    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      receipt: {
        processing: "unverified",
        providerCode: "processing_timeout",
      },
    });
    expect(Date.now() - startedAt).toBeLessThan(100);
  });

  it("does not swallow caller abort during files.info into an unverified receipt", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
    ]);
    const controller = new AbortController();
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      waitForProcessing: true,
      poll: { timeoutMs: 5_000 },
      fetch: (input, init) => {
        if (input !== FILE_INFO_URL) {
          return fake.request(input, init);
        }
        controller.abort("stop polling");
        return new Promise<SlackFetchResponse>((_resolve, reject) => {
          const rejectAbort = (): void => {
            reject(new Error("aborted"));
          };
          if (init.signal?.aborted === true) {
            rejectAbort();
          } else {
            init.signal?.addEventListener("abort", rejectAbort, { once: true });
          }
        });
      },
    });

    await expect(
      uploader.upload(bytesImage(), {
        signal: controller.signal,
        deadlineMs: undefined,
      }),
    ).rejects.toMatchObject({
      name: "OperationAbortedError",
      code: "operation_aborted",
      stage: SlackUploadStage.FileInfo,
      receipts: [
        expect.objectContaining({
          phase: "completed",
          processing: "pending",
          retrySafety: "never",
        }),
      ],
    });
  });

  it("does not swallow caller abort during poll sleep into an unverified receipt", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      unprocessedFileResponse(),
    ]);
    const controller = new AbortController();
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      waitForProcessing: true,
      poll: {
        intervalMs: 1_000,
        timeoutMs: 5_000,
        sleep: () =>
          new Promise<void>(() => {
            controller.abort("stop sleep");
          }),
      },
      fetch: (input, init) => fake.request(input, init),
    });

    await expect(
      uploader.upload(bytesImage(), {
        signal: controller.signal,
        deadlineMs: undefined,
      }),
    ).rejects.toMatchObject({
      name: "OperationAbortedError",
      code: "operation_aborted",
      stage: SlackUploadStage.ProcessingTimeout,
      receipts: [
        expect.objectContaining({
          phase: "completed",
          processing: "pending",
          retrySafety: "never",
        }),
      ],
    });
  });

  it("does not remap a tighter operation deadline into processing_timeout", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      requestTimeoutMs: 1_000,
      waitForProcessing: true,
      poll: { timeoutMs: 5_000 },
      fetch: (input, init) => {
        if (input !== FILE_INFO_URL) {
          return fake.request(input, init);
        }
        return new Promise<SlackFetchResponse>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("deadline")), {
            once: true,
          });
        });
      },
    });

    const startedAt = Date.now();
    await expect(
      uploader.upload(bytesImage(), {
        signal: undefined,
        deadlineMs: Date.now() + 50,
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      code: "operation_deadline_exceeded",
      receipts: [
        expect.objectContaining({
          phase: "completed",
          processing: "pending",
          retrySafety: "never",
        }),
      ],
    });
    expect(Date.now() - startedAt).toBeLessThan(200);
  });

  it("bounds a slow poll sleep by the absolute poll deadline", async () => {
    const fake = new FakeSlackFetch([
      uploadTargetResponse(),
      rawResponse(200),
      slackResponse({ ok: true }),
      unprocessedFileResponse(),
    ]);
    const uploader = new FetchSlackUploader({
      token: "xoxb-test",
      waitForProcessing: true,
      poll: {
        intervalMs: 1_000,
        timeoutMs: 10,
        sleep: () => new Promise<void>(() => {}),
      },
      fetch: (input, init) => fake.request(input, init),
    });

    const startedAt = Date.now();
    await expect(uploader.upload(bytesImage(), CONTEXT)).resolves.toMatchObject({
      receipt: {
        processing: "unverified",
        providerCode: "processing_timeout",
      },
    });
    expect(Date.now() - startedAt).toBeLessThan(100);
  });
});

interface FetchCall {
  readonly input: string;
  readonly init: SlackFetchRequestInit;
}

class FakeSlackFetch {
  readonly calls: FetchCall[];
  private readonly responses: ReadonlyArray<SlackFetchResponse>;
  private responseIndex: number;

  constructor(responses: ReadonlyArray<SlackFetchResponse>) {
    this.calls = [];
    this.responses = responses;
    this.responseIndex = 0;
  }

  async request(input: string, init: SlackFetchRequestInit): Promise<SlackFetchResponse> {
    this.calls.push({ input, init });
    const response = this.responses[this.responseIndex];
    this.responseIndex += 1;
    if (response === undefined) {
      throw new Error(`Unexpected fetch call: ${input}`);
    }
    return response;
  }
}

class FakeResponse implements SlackFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  private readonly payload: unknown;

  constructor(status: number, payload: unknown) {
    this.ok = status >= 200 && status < 300;
    this.status = status;
    this.payload = payload;
  }

  async json(): Promise<unknown> {
    return this.payload;
  }
}

class FakeTime {
  readonly sleeps: number[];
  private currentTime: number;

  constructor() {
    this.sleeps = [];
    this.currentTime = 0;
  }

  now(): number {
    return this.currentTime;
  }

  async sleep(milliseconds: number): Promise<void> {
    this.sleeps.push(milliseconds);
    this.currentTime += milliseconds;
  }
}

function uploaderWith(fake: FakeSlackFetch): FetchSlackUploader {
  return new FetchSlackUploader({
    token: "xoxb-test",
    fetch: (input, init) => fake.request(input, init),
    waitForProcessing: true,
    poll: {
      intervalMs: 0,
      maxAttempts: 2,
      timeoutMs: 1_000,
      sleep: async () => {},
      clock: () => 0,
    },
  });
}

function bytesImage(): BytesImage {
  return {
    kind: "bytes",
    data: new Uint8Array([1, 2, 3, 4]),
    mimeType: "image/png",
    filename: "diagram.png",
  };
}

function uploadTargetResponse(): SlackFetchResponse {
  return slackResponse({
    ok: true,
    upload_url: UPLOAD_URL,
    file_id: "F123",
  });
}

function unprocessedFileResponse(): SlackFetchResponse {
  return slackResponse({
    ok: true,
    file: {
      id: "F123",
      mimetype: "image/png",
      filetype: "png",
    },
  });
}

function processedFileResponse(fileId: string): SlackFetchResponse {
  return slackResponse({
    ok: true,
    file: {
      id: fileId,
      mimetype: "image/png",
      filetype: "png",
      original_w: 640,
      original_h: 360,
    },
  });
}

function slackResponse(payload: unknown): SlackFetchResponse {
  return new FakeResponse(200, payload);
}

function rawResponse(status: number): SlackFetchResponse {
  return new FakeResponse(status, undefined);
}

function neverJsonResponse(): SlackFetchResponse {
  return {
    ok: true,
    status: 200,
    json: () => new Promise<unknown>(() => {}),
  };
}

function parseForm(body: string | Uint8Array | undefined): Readonly<Record<string, string>> {
  if (typeof body !== "string") {
    throw new Error("Expected form body");
  }
  const output: Record<string, string> = {};
  for (const field of body.split("&")) {
    const [encodedName, encodedValue] = field.split("=");
    if (encodedName !== undefined && encodedValue !== undefined) {
      output[decodeURIComponent(encodedName)] = decodeURIComponent(encodedValue);
    }
  }
  return output;
}
