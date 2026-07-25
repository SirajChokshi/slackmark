"use client";

import { BlockKit } from "react-blockkit";
import type { ReactElement } from "react";
import { rasterExamples, rasterImages, rasterToolchain } from "../generated/raster-examples.js";
import { PreviewFrame } from "./preview-frame.js";
import { SlackPreviewChrome } from "./slack-preview-chrome.js";

const EMBED_SCROLL_CSS = `
.raster-example-scroll {
  overflow-x: auto;
  scrollbar-width: thin;
}
`;

interface ImageBlockShape {
  readonly type: string;
  readonly image_url?: string;
  readonly slack_file?: { readonly id?: string };
}

/**
 * Swaps the recorded `slack_file.id` (and the renderer's remote URL) for the
 * committed bytes so the browser can paint them. The JSON disclosure shows the
 * untouched payload, so the substitution never hides what convert() returned.
 */
function withLocalImages(
  blocks: readonly unknown[],
  imagesByFileId: Readonly<Record<string, string>>,
  imagesByUrl: Readonly<Record<string, string>>,
): readonly unknown[] {
  return blocks.map((block) => {
    const candidate = block as ImageBlockShape;
    if (candidate.type !== "image") {
      return block;
    }
    const urlKey = candidate.image_url === undefined ? undefined : imagesByUrl[candidate.image_url];
    if (urlKey !== undefined) {
      return { ...candidate, image_url: rasterImages[urlKey]?.dataUri };
    }
    const fileId = candidate.slack_file?.id;
    const fileKey = fileId === undefined ? undefined : imagesByFileId[fileId];
    if (fileKey !== undefined) {
      const { slack_file: _dropped, ...rest } = candidate;
      return { ...rest, slack_file: { url: rasterImages[fileKey]?.dataUri } };
    }
    return block;
  });
}

export interface RasterExampleProps {
  readonly id: keyof typeof rasterExamples;
  /** Preview viewport height in px (default 260). */
  readonly previewHeight?: number;
}

export function RasterExample({ id, previewHeight = 260 }: RasterExampleProps): ReactElement {
  const example = rasterExamples[id];
  if (example === undefined) {
    throw new Error(`Unknown raster example: ${id}`);
  }
  const blocks = withLocalImages(example.blocks, example.imagesByFileId, example.imagesByUrl);
  const usedImages = [
    ...new Set([...Object.values(example.imagesByFileId), ...Object.values(example.imagesByUrl)]),
  ]
    .map((key) => rasterImages[key])
    .filter((image) => image !== undefined);
  // Only Mermaid/KaTeX go through Chromium. A URL renderer like Kroki never
  // touches it, so citing the puppeteer version on that figure would mislead.
  const usesLocalRenderer = Object.keys(example.imagesByFileId).length > 0;

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      <pre className="m-0 overflow-x-auto border-b border-soft bg-panel px-4 py-3 font-mono text-sm leading-relaxed text-ink">
        {example.markdown}
      </pre>
      <div className="overflow-hidden bg-white" style={{ height: previewHeight }}>
        <PreviewFrame>
          <style>{EMBED_SCROLL_CSS}</style>
          <div className="raster-example-scroll">
            <SlackPreviewChrome>
              <BlockKit data={blocks} />
            </SlackPreviewChrome>
          </div>
        </PreviewFrame>
      </div>
      <figcaption className="border-t border-soft bg-panel/60 px-4 py-2 text-xs text-muted">
        {example.caption} Recorded from a real <code className="font-mono">slackmark-node</code> run
        rather than rasterized live
        {usedImages.length > 0
          ? `, so the ${usedImages.length === 1 ? "picture" : "pictures"} above came out of the renderer itself.`
          : ". This one produced no image, which is the point."}
      </figcaption>
      {example.degradations.length > 0 ? (
        <ul className="m-0 grid list-none gap-1 border-t border-soft bg-panel/60 px-4 py-2 text-xs text-muted">
          {example.degradations.map((degradation, index) => (
            <li key={`${degradation.path}-${String(index)}`}>
              <code className="font-mono">{degradation.nodeType}</code> {degradation.from} →{" "}
              {degradation.to} · {degradation.reason}
            </li>
          ))}
        </ul>
      ) : null}
      <details className="border-t border-soft bg-panel/60 px-4 py-2 text-xs text-muted">
        <summary className="cursor-pointer font-semibold">
          Block Kit JSON
          {example.degradations.length > 0
            ? ` · ${String(example.degradations.length)} ${
                example.degradations.length === 1 ? "degradation" : "degradations"
              }`
            : ""}
        </summary>
        <p className="mt-2 mb-1 leading-relaxed">
          Chromium cannot run in a browser, so this figure replays a committed recording of a real{" "}
          <code className="font-mono">createNodeConverter()</code> run
          {usesLocalRenderer
            ? ` (slackmark-node with mermaid ${rasterToolchain.mermaidVersion}, KaTeX ${rasterToolchain.katexVersion}, Chromium via puppeteer ${rasterToolchain.puppeteerVersion})`
            : ""}
          . Regenerate it with <code className="font-mono">pnpm docs:raster-examples</code>.
          {usedImages.length > 0
            ? ` The ${usedImages.length === 1 ? "picture is" : "pictures are"} painted from PNG bytes committed to this repo (${usedImages
                .map(
                  (image) =>
                    `${String(image.width)}×${String(image.height)}, ${String(
                      Math.round(image.byteLength / 102.4) / 10,
                    )} kB, ${image.origin}`,
                )
                .join(
                  "; ",
                )}), substituted for the payload's image reference because a browser cannot fetch it.`
            : ""}
          {Object.keys(example.imagesByFileId).length > 0
            ? " A capturing stub stood in for the Slack uploader, so the slack_file IDs below are synthetic; a real upload returns workspace file IDs."
            : ""}{" "}
          Nothing else was touched: the JSON below is what{" "}
          <code className="font-mono">convert()</code> returned.
        </p>
        <pre className="mt-2 mb-1 max-h-[320px] overflow-auto rounded border border-soft bg-white px-3 py-2 font-mono text-xs leading-relaxed text-ink">
          {JSON.stringify(example.blocks, null, 2)}
        </pre>
      </details>
    </figure>
  );
}
