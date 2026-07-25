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
  /** Per-call ConvertOptions serializable from MDX (e.g. a capability preset). */
  readonly options?: ConvertOptions;
}

type PreviewState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly result: ConversionResult }
  | { readonly kind: "rejected" };

export function ConvertExample({
  source,
  previewHeight = 240,
  options,
}: ConvertExampleProps): ReactElement {
  const [state, setState] = useState<PreviewState>({ kind: "loading" });
  const [scale, setScale] = useState(1);
  const hostRef = useRef<HTMLDivElement>(null);
  // MDX passes inline options objects; stabilize on value so parent re-renders
  // do not retrigger convert().
  const optionsKey = JSON.stringify(options ?? null);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    const callOptions: ConvertOptions | undefined =
      optionsKey === "null" ? undefined : (JSON.parse(optionsKey) as ConvertOptions);
    void (async () => {
      // convert() never throws on markdown, but a bad `options` prop throws
      // ConfigurationError — show a rejected state, not a spinner or empty emit.
      try {
        const converted = await converter.convert(source, callOptions);
        if (!cancelled) {
          setState({ kind: "ready", result: converted });
        }
      } catch {
        if (!cancelled) {
          setState({ kind: "rejected" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, optionsKey]);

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

  const result = state.kind === "ready" ? state.result : undefined;
  // Only chart blocks carry a fixed min-width; fluid content stays at 1:1.
  const hasFixedWidthBlock =
    result !== undefined && result.blocks.some((block) => block.type === "data_visualization");
  const effectiveScale = hasFixedWidthBlock ? scale : 1;

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      <pre className="m-0 max-h-[400px] overflow-auto border-b border-soft bg-panel px-4 py-3 font-mono text-sm leading-relaxed text-ink">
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
                {state.kind === "loading" ? (
                  <div className="preview-empty">
                    <strong>Converting markdown…</strong>
                  </div>
                ) : state.kind === "rejected" ? (
                  <div className="preview-empty">
                    <strong>Conversion options rejected.</strong>
                  </div>
                ) : result !== undefined && result.blocks.length > 0 ? (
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
      {result !== undefined && result.degradations.length > 0 ? (
        <ul className="m-0 grid list-none gap-1 border-t border-soft bg-panel/60 px-4 py-2 text-xs text-muted">
          {result.degradations.map((degradation, index) => (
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
          {result !== undefined && result.degradations.length > 0
            ? ` · ${String(result.degradations.length)} ${
                result.degradations.length === 1 ? "degradation" : "degradations"
              }`
            : ""}
        </summary>
        <pre className="mt-2 mb-1 max-h-[320px] overflow-auto rounded border border-soft bg-white px-3 py-2 font-mono text-xs leading-relaxed text-ink">
          {state.kind === "loading"
            ? "…"
            : state.kind === "rejected"
              ? "/* conversion options rejected */"
              : JSON.stringify(result?.blocks ?? [], null, 2)}
        </pre>
      </details>
    </figure>
  );
}
