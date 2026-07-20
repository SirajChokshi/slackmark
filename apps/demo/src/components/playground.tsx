"use client";

import { json as jsonLanguage } from "@codemirror/lang-json";
import { lazy, Suspense, useDeferredValue, useMemo, useState, type ReactElement } from "react";
import {
  BlockKit,
  parseBlockKitData,
  type BlockKitAction,
  type BlockKitData,
} from "gfm-to-slack-react";
import { DEFAULT_JSON } from "../default-payload.js";

const CodeMirror = lazy(() => import("@uiw/react-codemirror"));

type ParseResult =
  | { readonly data: BlockKitData; readonly ok: true }
  | { readonly message: string; readonly ok: false };

const EDITOR_SETUP = Object.freeze({
  bracketMatching: true,
  closeBrackets: true,
  foldGutter: false,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  lineNumbers: true,
});

function parsePayload(value: string): ParseResult {
  try {
    return {
      data: parseBlockKitData(value),
      ok: true,
    };
  } catch (error) {
    return {
      message: error instanceof Error ? error.message : "Invalid Block Kit payload",
      ok: false,
    };
  }
}

function actionLabel(action: BlockKitAction): string {
  const values = action.values === undefined ? (action.value ?? "") : action.values.join(", ");
  return values.length === 0 ? action.actionId : `${action.actionId}: ${values}`;
}

export function Playground(): ReactElement {
  const [source, setSource] = useState(DEFAULT_JSON);
  const [lastAction, setLastAction] = useState<string | undefined>(undefined);
  const deferredSource = useDeferredValue(source);
  const parseResult = useMemo(() => parsePayload(deferredSource), [deferredSource]);
  const editorExtensions = useMemo(() => [jsonLanguage()], []);
  const isUpdating = source !== deferredSource;

  return (
    <section className="playground" aria-labelledby="playground-title">
      <div className="playground-heading">
        <div>
          <p className="eyebrow">Interactive playground</p>
          <h2 id="playground-title">Edit JSON. See Slack.</h2>
        </div>
        <button
          className="quiet-button"
          onClick={() => {
            setSource(DEFAULT_JSON);
            setLastAction(undefined);
          }}
          type="button"
        >
          Reset example
        </button>
      </div>

      <div className="playground-grid">
        <section className="workspace-panel editor-panel" aria-label="Payload editor">
          <div className="panel-toolbar">
            <div>
              <span className="panel-kicker">Payload</span>
              <span className="panel-caption">Block Kit JSON</span>
            </div>
            <span
              className={`status ${parseResult.ok ? "status-valid" : "status-error"}`}
              role="status"
            >
              {isUpdating ? "Updating" : parseResult.ok ? "Valid" : "Invalid"}
            </span>
          </div>
          <Suspense fallback={<div className="editor-loading">Loading JSON editor…</div>}>
            <CodeMirror
              aria-label="Block Kit JSON"
              basicSetup={EDITOR_SETUP}
              extensions={editorExtensions}
              height="520px"
              onChange={setSource}
              theme="light"
              value={source}
            />
          </Suspense>
          {parseResult.ok ? (
            <p className="editor-help">Strictly validated against the current Block Kit surface.</p>
          ) : (
            <p className="editor-error">{parseResult.message}</p>
          )}
        </section>

        <section className="workspace-panel preview-panel" aria-label="Slack preview">
          <div className="panel-toolbar">
            <div>
              <span className="panel-kicker">Preview</span>
              <span className="panel-caption">Desktop message</span>
            </div>
            <span className="live-dot">
              <span aria-hidden="true" />
              Live
            </span>
          </div>

          <div className="preview-canvas">
            <article className="slack-message">
              <div className="app-avatar" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="message-body">
                <div className="message-meta">
                  <strong>Blocksmith</strong>
                  <span className="app-badge">APP</span>
                  <span>10:42 AM</span>
                </div>
                {parseResult.ok ? (
                  <BlockKit
                    data={parseResult.data}
                    onAction={(action) => {
                      setLastAction(actionLabel(action));
                    }}
                  />
                ) : (
                  <div className="preview-empty">
                    <span aria-hidden="true">{"{ }"}</span>
                    <strong>Fix the JSON to restore the preview.</strong>
                    <p>Your last valid message stays safely out of the way.</p>
                  </div>
                )}
                {lastAction === undefined ? null : (
                  <p className="action-receipt" role="status">
                    Action received · {lastAction}
                  </p>
                )}
              </div>
            </article>
          </div>
        </section>
      </div>
    </section>
  );
}
