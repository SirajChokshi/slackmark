"use client";

import { markdown as markdownLanguage } from "@codemirror/lang-markdown";
import { convert, type ConversionResult } from "gfm-to-slack";
import { BlockKit } from "gfm-to-slack-react";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactElement } from "react";
import { SHOWCASE_MARKDOWN } from "../markdown-sample.js";
import { PreviewFrame } from "./preview-frame.js";

const CodeMirror = lazy(() => import("@uiw/react-codemirror"));

/** Owner spec: live re-convert on input, debounced ~150-300ms. */
const CONVERT_DEBOUNCE_MS = 200;

type RightPaneView = "preview" | "json";

interface ConvertedState {
  readonly result: ConversionResult;
  readonly source: string;
}

const EDITOR_SETUP = Object.freeze({
  bracketMatching: true,
  closeBrackets: true,
  foldGutter: false,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  lineNumbers: true,
});

export function MarkdownPlayground(): ReactElement {
  const [source, setSource] = useState(SHOWCASE_MARKDOWN);
  const [view, setView] = useState<RightPaneView>("preview");
  const [converted, setConverted] = useState<ConvertedState | undefined>(undefined);
  const editorExtensions = useMemo(() => [markdownLanguage()], []);

  useEffect(() => {
    // Debounce keystrokes; the cancelled flag guards the async race so only
    // the latest conversion ever reaches state. convert() is total and never
    // rejects on user markdown.
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const result = await convert(source);
        if (!cancelled) {
          setConverted({ result, source });
        }
      })();
    }, CONVERT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source]);

  const blocksJson = useMemo(
    () => (converted === undefined ? "" : JSON.stringify(converted.result.blocks, null, 2)),
    [converted],
  );
  const isUpdating = converted === undefined || converted.source !== source;
  const blockCount = converted?.result.blocks.length ?? 0;
  const degradations = converted?.result.degradations ?? [];

  return (
    <section className="playground" aria-label="Markdown playground">
      <div className="playground-grid">
        <section className="workspace-panel editor-panel" aria-label="Markdown editor">
          <div className="panel-toolbar">
            <div>
              <span className="panel-kicker">Markdown</span>
              <span className="panel-caption">GitHub-Flavored Markdown, converted as you type</span>
            </div>
            <div className="panel-actions">
              <span className="status status-valid" role="status">
                {isUpdating ? "Updating" : `${blockCount} ${blockCount === 1 ? "block" : "blocks"}`}
              </span>
              <a className="quiet-button" href="/">
                JSON playground
              </a>
              <button
                className="quiet-button"
                onClick={() => {
                  setSource(SHOWCASE_MARKDOWN);
                }}
                type="button"
              >
                Reset
              </button>
            </div>
          </div>
          <Suspense fallback={<div className="editor-loading">Loading markdown editor…</div>}>
            <CodeMirror
              aria-label="Markdown source"
              basicSetup={EDITOR_SETUP}
              extensions={editorExtensions}
              height="calc(100vh - 138px)"
              onChange={(value) => {
                setSource(value);
              }}
              theme="light"
              value={source}
            />
          </Suspense>
          <p className="editor-help">
            Converted with gfm-to-slack convert(); fallbacks are listed under the preview.
          </p>
        </section>

        <section className="workspace-panel preview-panel" aria-label="Block Kit output">
          <div className="panel-toolbar">
            <div>
              <span className="panel-kicker">
                {view === "preview" ? "Preview" : "Block Kit JSON"}
              </span>
              <span className="panel-caption">
                {view === "preview"
                  ? "Rendered with gfm-to-slack-react"
                  : "blocks returned by convert()"}
              </span>
            </div>
            <div className="panel-actions">
              <span className="live-dot">
                <span aria-hidden="true" />
                Live
              </span>
              <button
                aria-pressed={view === "json"}
                className="quiet-button"
                onClick={() => {
                  setView(view === "preview" ? "json" : "preview");
                }}
                type="button"
              >
                {view === "preview" ? "View JSON" : "View preview"}
              </button>
            </div>
          </div>

          {view === "preview" ? (
            <div className="preview-canvas">
              <PreviewFrame>
                <article className="slack-message">
                  <div className="app-avatar" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="message-body">
                    <div className="message-meta">
                      <strong>Your App</strong>
                      <span className="app-badge">APP</span>
                      <span>10:42 AM</span>
                    </div>
                    {converted !== undefined && blockCount > 0 ? (
                      <BlockKit data={converted.result.blocks} />
                    ) : (
                      <div className="preview-empty">
                        <span aria-hidden="true">{"</>"}</span>
                        <strong>
                          {converted === undefined
                            ? "Converting markdown…"
                            : "Type some markdown to see the preview."}
                        </strong>
                      </div>
                    )}
                  </div>
                </article>
              </PreviewFrame>
            </div>
          ) : (
            <pre className="blocks-json">{blocksJson}</pre>
          )}

          {degradations.length > 0 ? (
            <details className="degradation-panel">
              <summary>
                {degradations.length} {degradations.length === 1 ? "fallback" : "fallbacks"} applied
              </summary>
              <ul>
                {degradations.map((degradation, index) => (
                  <li key={`${degradation.path}-${String(index)}`}>
                    <code>{degradation.nodeType}</code> {degradation.from} → {degradation.to} ·{" "}
                    {degradation.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      </div>
    </section>
  );
}
