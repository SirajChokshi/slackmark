"use client";

import { json as jsonLanguage } from "@codemirror/lang-json";
import { lazy, Suspense, useDeferredValue, useMemo, useState, type ReactElement } from "react";
import {
  BlockKit,
  parseBlockKitData,
  type BlockKitAction,
  type BlockKitData,
} from "gfm-to-slack-react";
import {
  DEFAULT_TEMPLATE_ID,
  DEMO_TEMPLATES,
  findTemplate,
  requireTemplate,
} from "../templates.js";
import { PreviewFrame } from "./preview-frame.js";

const CodeMirror = lazy(() => import("@uiw/react-codemirror"));
const CUSTOM_TEMPLATE_ID = "custom";
const INITIAL_TEMPLATE = requireTemplate(DEFAULT_TEMPLATE_ID);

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
  const [source, setSource] = useState(INITIAL_TEMPLATE.json);
  const [selectedTemplateId, setSelectedTemplateId] = useState(INITIAL_TEMPLATE.id);
  const [lastAction, setLastAction] = useState<string | undefined>(undefined);
  const deferredSource = useDeferredValue(source);
  const parseResult = useMemo(() => parsePayload(deferredSource), [deferredSource]);
  const editorExtensions = useMemo(() => [jsonLanguage()], []);
  const isUpdating = source !== deferredSource;
  const selectedTemplate = findTemplate(selectedTemplateId);

  return (
    <section className="playground" aria-label="Block Kit playground">
      <div className="playground-grid">
        <section className="workspace-panel editor-panel" aria-label="Payload editor">
          <div className="panel-toolbar">
            <div className="template-picker">
              <select
                aria-label="Use case template"
                className="template-select"
                onChange={(event) => {
                  const template = requireTemplate(event.currentTarget.value);
                  setSelectedTemplateId(template.id);
                  setSource(template.json);
                  setLastAction(undefined);
                }}
                value={selectedTemplateId}
              >
                {selectedTemplateId === CUSTOM_TEMPLATE_ID ? (
                  <option value={CUSTOM_TEMPLATE_ID}>Custom JSON</option>
                ) : null}
                {DEMO_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.label}
                  </option>
                ))}
              </select>
              <span className="panel-caption">
                {selectedTemplate?.description ?? "Custom Block Kit JSON"}
              </span>
            </div>
            <div className="panel-actions">
              <span
                className={`status ${parseResult.ok ? "status-valid" : "status-error"}`}
                role="status"
              >
                {isUpdating ? "Updating" : parseResult.ok ? "Valid" : "Invalid"}
              </span>
              <a className="quiet-button" href="/markdown">
                Markdown playground
              </a>
              <button
                className="quiet-button"
                onClick={() => {
                  const template = selectedTemplate ?? INITIAL_TEMPLATE;
                  setSelectedTemplateId(template.id);
                  setSource(template.json);
                  setLastAction(undefined);
                }}
                type="button"
              >
                Reset
              </button>
            </div>
          </div>
          <Suspense fallback={<div className="editor-loading">Loading JSON editor…</div>}>
            <CodeMirror
              aria-label="Block Kit JSON"
              basicSetup={EDITOR_SETUP}
              extensions={editorExtensions}
              height="calc(100vh - 138px)"
              onChange={(value) => {
                setSource(value);
                if (selectedTemplate?.json !== value) {
                  setSelectedTemplateId(CUSTOM_TEMPLATE_ID);
                }
              }}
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
              <span className="panel-caption">
                {selectedTemplate?.label ?? "Custom JSON"} · Desktop message
              </span>
            </div>
            {lastAction === undefined ? (
              <span className="live-dot">
                <span aria-hidden="true" />
                Live
              </span>
            ) : (
              <span className="action-status" role="status">
                Action · {lastAction}
              </span>
            )}
          </div>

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
                    </div>
                  )}
                </div>
              </article>
            </PreviewFrame>
          </div>
        </section>
      </div>
    </section>
  );
}
