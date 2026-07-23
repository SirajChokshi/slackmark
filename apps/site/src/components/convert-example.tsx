"use client";

import { BlockKit } from "react-blockkit";
import { useEffect, useState, type ReactElement } from "react";
import { createConverter, type ConversionResult, type ConvertOptions } from "slackmark";
import { PreviewFrame } from "./preview-frame.js";
import { SlackPreviewChrome } from "./slack-preview-chrome.js";

const converter = createConverter();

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

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const converted = await converter.convert(source, options);
      if (!cancelled) {
        setResult(converted);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, options]);

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      <pre className="m-0 overflow-x-auto border-b border-soft bg-panel px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
        {source}
      </pre>
      <div className="bg-white" style={{ height: previewHeight }}>
        <PreviewFrame>
          <SlackPreviewChrome>
            {result !== undefined && result.blocks.length > 0 ? (
              <BlockKit data={result.blocks} />
            ) : (
              <div className="preview-empty">
                <strong>Converting markdown…</strong>
              </div>
            )}
          </SlackPreviewChrome>
        </PreviewFrame>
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
