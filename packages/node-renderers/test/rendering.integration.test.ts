import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import { createConverter, type BytesImage, type SlackUploader, validateBlocks } from "slackmark";

import {
  KatexRenderer,
  LocalKatexAssetLoader,
  MermaidCliRenderer,
  NodeRenderErrorCode,
  PuppeteerBrowserLauncher,
  PuppeteerRenderRuntime,
} from "../src/index.js";

const CI_LAUNCH_OPTIONS = {
  // GitHub-hosted Ubuntu disables the user namespaces Chrome's sandbox needs.
  // Production defaults remain sandboxed; this exception is test-runner only.
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
};

it("renders and uploads real Mermaid and KaTeX PNGs with denied browser egress", async () => {
  const runtime = new PuppeteerRenderRuntime({
    launcher: new PuppeteerBrowserLauncher(),
    launchOptions: CI_LAUNCH_OPTIONS,
    concurrency: 2,
    maxQueueSize: 4,
    timeoutMs: 30_000,
  });
  const server = createServer((_request, response) => {
    serverRequests += 1;
    response.end("unexpected");
  });
  let serverRequests = 0;

  try {
    await listen(server);
    const address = server.address() as AddressInfo;
    const navigation = await runtime.run(async (context) => {
      const page = await context.newPage();
      try {
        await page.goto(`http://127.0.0.1:${String(address.port)}/private`, {
          timeout: 2_000,
          waitUntil: "domcontentloaded",
        });
        return "loaded";
      } catch {
        return "blocked";
      }
    });
    expect(navigation).toBe("blocked");
    expect(serverRequests).toBe(0);

    const uploader = new RecordingUploader();
    const converter = createConverter({
      enableMath: true,
      renderers: [
        new MermaidCliRenderer({ runtime }),
        new KatexRenderer({
          runtime,
          assets: new LocalKatexAssetLoader(),
        }),
      ],
      uploader,
    });
    const result = await converter.convert(`# Rendered locally

\`\`\`mermaid
flowchart LR
  Agent --> Slack
\`\`\`

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$`);

    validateBlocks(result.blocks);
    expect(result.degradations).toEqual([]);
    expect(uploader.uploads).toHaveLength(2);
    expect(uploader.uploads[0]?.filename).toMatch(/^mermaid-[a-f0-9]{16}\.png$/u);
    expect(uploader.uploads[1]?.filename).toMatch(/^math-[a-f0-9]{16}\.png$/u);
    for (const upload of uploader.uploads) {
      expect(Array.from(upload.data.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(upload.data.byteLength).toBeGreaterThan(1_000);
    }
    expect(
      result.blocks.filter((block) => block.type === "image").map((block) => block.slack_file),
    ).toEqual([{ id: "F_RENDER_1" }, { id: "F_RENDER_2" }]);

    const artifactDirectory =
      process.env["SLACKMARK_ARTIFACT_DIR"] ??
      fileURLToPath(new URL("../test-results/node-renderers/", import.meta.url));
    await mkdir(artifactDirectory, { recursive: true });
    for (const upload of uploader.uploads) {
      await writeFile(`${artifactDirectory}/${upload.filename}`, upload.data);
    }
    await writeFile(
      `${artifactDirectory}/slack-payload.json`,
      `${JSON.stringify({ blocks: result.blocks, text: result.text }, undefined, 2)}\n`,
    );
  } finally {
    await closeServer(server);
    await runtime.close();
  }
}, 60_000);

it("does not start a render callback after browser startup times out", async () => {
  const runtime = new PuppeteerRenderRuntime({
    launcher: new PuppeteerBrowserLauncher(),
    launchOptions: CI_LAUNCH_OPTIONS,
    timeoutMs: 1,
  });
  let callbackRan = false;

  try {
    await expect(
      runtime.run(async () => {
        callbackRan = true;
      }),
    ).rejects.toMatchObject({ code: NodeRenderErrorCode.Timeout });
  } finally {
    await runtime.close();
  }
  expect(callbackRan).toBe(false);
}, 60_000);

class RecordingUploader implements SlackUploader {
  readonly uploads: BytesImage[];

  constructor() {
    this.uploads = [];
  }

  upload(image: BytesImage): Promise<{ readonly fileId: string }> {
    this.uploads.push(image);
    return Promise.resolve({ fileId: `F_RENDER_${String(this.uploads.length)}` });
  }
}

function listen(server: ReturnType<typeof createServer>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

function closeServer(server: ReturnType<typeof createServer>): Promise<void> {
  if (!server.listening) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error === undefined) {
        resolve();
      } else {
        reject(error);
      }
    });
  });
}
