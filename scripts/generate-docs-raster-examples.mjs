#!/usr/bin/env node
/**
 * Runs the real slackmark-node pipeline and freezes its output into
 * apps/site/src/generated/raster-examples.ts, which the docs render.
 *
 * Everything committed here is produced by the shipped code path: Chromium
 * rasterizes the fence, core assembles the blocks, and the PNG bytes below are
 * byte-for-byte what the renderer handed the uploader. Nothing is redrawn or
 * touched up. Chromium cannot run in a browser, so the docs cannot rasterize
 * live; committing the real run is the closest honest substitute.
 *
 * Regenerate with `pnpm docs:raster-examples` after building the packages.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "apps/site/src/generated/raster-examples.ts");

const core = await import(path.join(ROOT, "packages/core/dist/index.js"));
const renderers = await import(path.join(ROOT, "packages/core/dist/renderers.js"));
const node = await import(path.join(ROOT, "packages/node-renderers/dist/index.js"));

const nodePackage = JSON.parse(
  await readFile(path.join(ROOT, "packages/node-renderers/package.json"), "utf8"),
);

/**
 * Stands in for FetchSlackUploader so the run produces real receipts and real
 * `slack_file` blocks without touching a Slack workspace. The image bytes it
 * receives are the renderer's actual output and are written out untouched.
 */
class CapturingUploader {
  constructor() {
    this.count = 0;
    this.captured = [];
  }

  upload(image) {
    this.count += 1;
    const fileId = `F09DOCS${String(this.count).padStart(4, "0")}`;
    this.captured.push({ fileId, image });
    return Promise.resolve({
      fileId,
      receipt: {
        kind: "upload",
        provider: "docs-capture",
        phase: core.UploadPhase.Completed,
        fileId,
        filename: image.filename,
        shared: false,
        processing: core.UploadProcessing.NotRequested,
        retrySafety: core.RetrySafety.Never,
      },
    });
  }
}

/** PNG dimensions live in the IHDR chunk, bytes 16..24. */
function pngSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const EXAMPLES = [
  {
    id: "overview-quickstart",
    caption: "The quickstart program's markdown, converted.",
    markdown: "```mermaid\nflowchart LR\n  Agent --> Slack\n```\n\n$$\nx^2 + y^2 = z^2\n$$",
  },
  {
    id: "mermaid-flowchart",
    caption: "A flowchart fence, rasterized by the built-in MermaidRenderer.",
    markdown: "```mermaid\nflowchart LR\n  Agent --> Review\n  Review --> Slack\n```",
  },
  {
    id: "mermaid-invalid",
    caption: "A syntax error in the fence. The rest of the message is unaffected.",
    markdown:
      "Deploy graph:\n\n```mermaid\nflowchart LR\n  A --> --> B\n```\n\nRollback is manual.",
  },
  {
    id: "math-display-and-inline",
    caption:
      "A $$ block becomes an image. Single dollars are left alone by default, so the prices survive.",
    markdown:
      "Compare $200/mo versus $350/mo before you read the integral.\n\n$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$",
  },
  {
    id: "kroki-plantuml",
    caption: "A PlantUML fence routed to KrokiRenderer, which emits a URL instead of bytes.",
    markdown: "~~~plantuml\nAlice -> Bob: authenticated request\nBob --> Alice: 200 OK\n~~~",
    additionalRenderers: () => [new renderers.KrokiRenderer()],
  },
];

const images = new Map();

function recordImage(bytes, meta) {
  const sha = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  if (!images.has(sha)) {
    const { width, height } = pngSize(bytes);
    images.set(sha, {
      sha,
      width,
      height,
      byteLength: bytes.byteLength,
      dataUri: `data:${meta.mimeType};base64,${Buffer.from(bytes).toString("base64")}`,
      ...meta,
    });
  }
  return sha;
}

/** Slack fetches renderer URLs itself; cache what the service actually returned. */
async function fetchUrlImage(imageUrl) {
  const response = await fetch(imageUrl, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${imageUrl} returned ${String(response.status)}`);
  const mimeType = response.headers.get("content-type")?.split(";")[0] ?? "";
  if (mimeType !== "image/png") throw new Error(`${imageUrl} returned ${mimeType}`);
  return new Uint8Array(await response.arrayBuffer());
}

const results = [];
for (const example of EXAMPLES) {
  const uploader = new CapturingUploader();
  const converter = node.createNodeConverter({
    uploader,
    ...(example.additionalRenderers ? { additionalRenderers: example.additionalRenderers() } : {}),
  });
  try {
    const result = await converter.convert(example.markdown, { timeoutMs: 60_000 });
    const byFileId = new Map();
    for (const { fileId, image } of uploader.captured) {
      byFileId.set(
        fileId,
        recordImage(image.data, {
          mimeType: image.mimeType,
          filename: image.filename,
          origin: "renderer bytes",
        }),
      );
    }
    const byImageUrl = new Map();
    for (const block of result.blocks) {
      if (block.type === "image" && typeof block.image_url === "string") {
        const bytes = await fetchUrlImage(block.image_url);
        byImageUrl.set(
          block.image_url,
          recordImage(bytes, {
            mimeType: "image/png",
            filename: "kroki.png",
            origin: "fetched from the renderer's URL",
          }),
        );
      }
    }
    results.push({
      id: example.id,
      caption: example.caption,
      markdown: example.markdown,
      blocks: result.blocks,
      text: result.text,
      degradations: result.degradations,
      receipts: result.receipts,
      imagesByFileId: Object.fromEntries(byFileId),
      imagesByUrl: Object.fromEntries(byImageUrl),
    });
    process.stdout.write(
      `${example.id}: ${String(result.blocks.length)} block(s), ` +
        `${String(uploader.captured.length)} upload(s), ` +
        `${String(result.degradations.length)} degradation(s)\n`,
    );
  } finally {
    await converter.close({ behavior: "drain", timeoutMs: 10_000 });
  }
}

const generated = {
  slackmarkVersion: JSON.parse(
    await readFile(path.join(ROOT, "packages/core/package.json"), "utf8"),
  ).version,
  mermaidVersion: nodePackage.dependencies.mermaid,
  katexVersion: nodePackage.dependencies.katex,
  puppeteerVersion: nodePackage.dependencies.puppeteer,
};

const body = `// GENERATED FILE — do not edit.
// Produced by scripts/generate-docs-raster-examples.mjs (\`pnpm docs:raster-examples\`).
//
// Every block, receipt, degradation and PNG below came out of a real
// createNodeConverter() run against the markdown stored beside it. The images
// are the renderer's own bytes, base64'd unmodified. Chromium cannot run in a
// browser, so the docs replay this recording instead of rasterizing live.
//
// Typing the payloads with slackmark's own exports means a recording that no
// longer matches the shipped contract fails typecheck instead of drifting.

import type { Block, Degradation, UploadReceipt } from "slackmark";

export interface RasterExampleImage {
  readonly sha: string;
  readonly width: number;
  readonly height: number;
  readonly byteLength: number;
  readonly mimeType: string;
  readonly filename: string;
  readonly origin: string;
  readonly dataUri: string;
}

export interface RasterExample {
  readonly id: string;
  readonly caption: string;
  readonly markdown: string;
  readonly blocks: readonly Block[];
  readonly text: string;
  readonly degradations: readonly Degradation[];
  readonly receipts: readonly UploadReceipt[];
  /** slack_file.id → key in rasterImages. */
  readonly imagesByFileId: Readonly<Record<string, string>>;
  /** image_url → key in rasterImages. */
  readonly imagesByUrl: Readonly<Record<string, string>>;
}

export const rasterToolchain = ${JSON.stringify(generated, null, 2)} as const;

export const rasterImages: Readonly<Record<string, RasterExampleImage>> = ${JSON.stringify(
  Object.fromEntries([...images].map(([sha, value]) => [sha, value])),
  null,
  2,
)};

export const rasterExamples: Readonly<Record<string, RasterExample>> = ${JSON.stringify(
  Object.fromEntries(results.map((r) => [r.id, r])),
  null,
  2,
)};
`;

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, body, "utf8");
process.stdout.write(
  `wrote ${path.relative(ROOT, OUT)} — ${String(images.size)} image(s), ` +
    `${String(Math.round(body.length / 1024))} kB\n`,
);
