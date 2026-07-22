"use client";

import { json as jsonLanguage } from "@codemirror/lang-json";
import {
  lazy,
  startTransition,
  Suspense,
  useDeferredValue,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import {
  BlockKit,
  parseBlockKitData,
  type BlockKitAction,
  type BlockKitData,
} from "react-blockkit";
import {
  DEFAULT_TEMPLATE_ID,
  DEMO_TEMPLATES,
  findTemplate,
  requireTemplate,
} from "../templates.js";
import {
  actionStatusClass,
  editorErrorClass,
  editorHelpClass,
  editorHostClass,
  editorLoadingClass,
  kickerClass,
  playgroundSectionClass,
  previewCanvasClass,
  toolbarClass,
  workspaceClass,
  workspaceEditorPaneClass,
  workspacePreviewPaneClass,
  workspaceSplitClass,
} from "./chrome.js";
import { PreviewFrame } from "./preview-frame.js";
import { SlackPreviewChrome } from "./slack-preview-chrome.js";
import { Select } from "./ui/select.js";

const CodeMirror = lazy(() => import("@uiw/react-codemirror"));
const CUSTOM_TEMPLATE_ID = "custom";
const INITIAL_TEMPLATE = requireTemplate(DEFAULT_TEMPLATE_ID);
const EDITOR_EXTENSIONS = [jsonLanguage()];
const TEMPLATE_OPTIONS = DEMO_TEMPLATES.map((template) => ({
  label: template.label,
  value: template.id,
}));
const CUSTOM_TEMPLATE_OPTION = { label: "Custom JSON", value: CUSTOM_TEMPLATE_ID };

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

const PREVIEW_EMPTY = (
  <div className="preview-empty">
    <span aria-hidden="true">{"{ }"}</span>
    <strong>Fix the JSON to restore the preview.</strong>
  </div>
);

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
  const selectedTemplate = findTemplate(selectedTemplateId);
  const templateOptions =
    selectedTemplateId === CUSTOM_TEMPLATE_ID
      ? [CUSTOM_TEMPLATE_OPTION, ...TEMPLATE_OPTIONS]
      : TEMPLATE_OPTIONS;

  return (
    <section aria-label="Block Kit playground" className={playgroundSectionClass}>
      <div className={workspaceClass}>
        <div className={workspaceSplitClass}>
          <section aria-label="Payload editor" className={workspaceEditorPaneClass}>
            <div className={toolbarClass}>
              <div className="min-w-0">
                <Select
                  ariaLabel="Use case template"
                  onValueChange={(next) => {
                    if (next === CUSTOM_TEMPLATE_ID) {
                      return;
                    }
                    const template = requireTemplate(next);
                    setSelectedTemplateId(template.id);
                    setSource(template.json);
                    setLastAction(undefined);
                  }}
                  options={templateOptions}
                  value={selectedTemplateId}
                />
              </div>
            </div>
            <Suspense fallback={<div className={editorLoadingClass}>Loading JSON editor…</div>}>
              <div className={editorHostClass}>
                <CodeMirror
                  aria-label="Block Kit JSON"
                  basicSetup={EDITOR_SETUP}
                  extensions={EDITOR_EXTENSIONS}
                  height="100%"
                  onChange={(value) => {
                    setSource(value);
                    if (selectedTemplate?.json !== value) {
                      setSelectedTemplateId(CUSTOM_TEMPLATE_ID);
                    }
                  }}
                  theme="light"
                  value={source}
                />
              </div>
            </Suspense>
            {parseResult.ok ? (
              <p className={editorHelpClass}>
                Strictly validated against the current Block Kit surface.
              </p>
            ) : (
              <p className={editorErrorClass}>{parseResult.message}</p>
            )}
          </section>

          <section aria-label="Slack preview" className={workspacePreviewPaneClass}>
            <div className={toolbarClass}>
              <div>
                <span className={kickerClass}>Preview</span>
              </div>
              {lastAction === undefined ? null : (
                <span className={actionStatusClass} role="status">
                  Action · {lastAction}
                </span>
              )}
            </div>

            <div className={previewCanvasClass}>
              <PreviewFrame>
                <SlackPreviewChrome>
                  {parseResult.ok ? (
                    <BlockKit
                      data={parseResult.data}
                      onAction={(action) => {
                        startTransition(() => {
                          setLastAction(actionLabel(action));
                        });
                      }}
                    />
                  ) : (
                    PREVIEW_EMPTY
                  )}
                </SlackPreviewChrome>
              </PreviewFrame>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
