"use client";

import { BlockKit } from "react-blockkit";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { createConverter, type ConversionResult, type ConvertOptions } from "slackmark";
import { PreviewFrame } from "./preview-frame.js";
import { SlackPreviewChrome } from "./slack-preview-chrome.js";

const converter = createConverter();

/**
 * Narrowest width the Slack preview lays out without clipping: chart blocks
 * have a 400px min-width card, plus avatar (36) + gap (8) + body padding (40).
 */
const PREVIEW_LAYOUT_WIDTH = 500;

/** Safety net for content wider than the layout width (visible thin scrollbar). */
const EMBED_SCROLL_CSS = `
.convert-example-scroll {
  overflow-x: auto;
  scrollbar-width: thin;
}
`;

export interface ConvertExampleProps {
  readonly source: string;
  /** Preview iframe height in px (default 240). */
  readonly previewHeight?: number;
  /** Per-call ConvertOptions, e.g. a capability preset. Must be serializable from MDX. */
  readonly options?: ConvertOptions;
}

/**
 * Docs-embedded convert() demo: markdown in, rendered Slack preview out,
 * with the emitted Block Kit JSON and any fallbacks behind a disclosure.
 */
export function ConvertExample({
  source,
  previewHeight = 240,
  options,
}: ConvertExampleProps): ReactElement {
  const [result, setResult] = useState<ConversionResult | undefined>(undefined);
  // Scale the whole preview down when the docs column is narrower than the
  // preview's minimum layout width, so charts stay legible on phones instead
  // of clipping at the right edge.
  const [scale, setScale] = useState(1);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // convert() never throws on markdown, but a bad `options` prop throws
      // ConfigurationError — degrade to a visible empty state, not a spinner.
      const converted = await converter.convert(source, options).catch((): ConversionResult => {
        return { blocks: [], text: " ", degradations: [] };
      });
      if (!cancelled) {
        setResult(converted);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, options]);

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? PREVIEW_LAYOUT_WIDTH;
      // Ignore zero-width reports (hidden/unmounted host): a 0 scale would
      // divide the preview height by zero and render scale(0).
      if (width > 0) {
        setScale(Math.min(1, width / PREVIEW_LAYOUT_WIDTH));
      }
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Only chart blocks carry a fixed min-width; fluid content stays at 1:1.
  const hasFixedWidthBlock =
    result !== undefined && result.blocks.some((block) => block.type === "data_visualization");
  const effectiveScale = hasFixedWidthBlock ? scale : 1;

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      <pre className="m-0 overflow-x-auto border-b border-soft bg-panel px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
        {source}
      </pre>
      <div className="overflow-hidden bg-white" ref={hostRef} style={{ height: previewHeight }}>
        <div
          style={{
            width: effectiveScale < 1 ? PREVIEW_LAYOUT_WIDTH : "100%",
            height: previewHeight / effectiveScale,
            transform: effectiveScale < 1 ? `scale(${effectiveScale})` : undefined,
            transformOrigin: "top left",
          }}
        >
          <PreviewFrame>
            <style>{EMBED_SCROLL_CSS}</style>
            <div className="convert-example-scroll">
              <SlackPreviewChrome>
                {result === undefined ? (
                  <div className="preview-empty">
                    <strong>Converting markdown…</strong>
                  </div>
                ) : result.blocks.length > 0 ? (
                  <BlockKit data={result.blocks} />
                ) : (
                  <div className="preview-empty">
                    <strong>No blocks emitted for this input.</strong>
                  </div>
                )}
              </SlackPreviewChrome>
            </div>
          </PreviewFrame>
        </div>
      </div>
      <details className="border-t border-soft bg-panel/60 px-4 py-2 text-[12px] text-muted">
        <summary className="cursor-pointer font-semibold">
          Block Kit JSON
          {result !== undefined && result.degradations.length > 0
            ? ` · ${String(result.degradations.length)} ${
                result.degradations.length === 1 ? "degradation" : "degradations"
              }`
            : ""}
        </summary>
        {result !== undefined && result.degradations.length > 0 ? (
          <ul className="mt-2 mb-0 grid list-disc gap-1 pl-5">
            {result.degradations.map((degradation, index) => (
              <li key={`${degradation.path}-${String(index)}`}>
                <code className="font-mono">{degradation.nodeType}</code> {degradation.from} →{" "}
                {degradation.to} · {degradation.reason}
              </li>
            ))}
          </ul>
        ) : null}
        <pre className="mt-2 mb-1 max-h-[320px] overflow-auto rounded border border-soft bg-white px-3 py-2 font-mono text-[12px] leading-relaxed text-ink">
          {result === undefined ? "…" : JSON.stringify(result.blocks, null, 2)}
        </pre>
      </details>
    </figure>
  );
}
