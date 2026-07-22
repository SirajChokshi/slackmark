"use client";

import { markdown as markdownLanguage } from "@codemirror/lang-markdown";
import { BlockKit } from "react-blockkit";
import {
  lazy,
  startTransition,
  Suspense,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import { convert, type ConversionResult } from "slackmark";
import {
  DEFAULT_MARKDOWN_TEMPLATE_ID,
  findMarkdownTemplate,
  MARKDOWN_TEMPLATES,
  requireMarkdownTemplate,
} from "../markdown-sample.js";
import { PreviewFrame } from "./preview-frame.js";
import { SlackPreviewChrome } from "./slack-preview-chrome.js";
import {
  actionsClass,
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
import { Select } from "./ui/select.js";
import { ViewToggle } from "./ui/view-toggle.js";

const CodeMirror = lazy(() => import("@uiw/react-codemirror"));

/** Soft floor so convert doesn't thrash on every keystroke; React defers the rest. */
const CONVERT_DEBOUNCE_MS = 200;
const CUSTOM_TEMPLATE_ID = "custom";
const INITIAL_TEMPLATE = requireMarkdownTemplate(DEFAULT_MARKDOWN_TEMPLATE_ID);
const EDITOR_EXTENSIONS = [markdownLanguage()];
const TEMPLATE_OPTIONS = MARKDOWN_TEMPLATES.map((template) => ({
  label: template.label,
  value: template.id,
}));
const CUSTOM_TEMPLATE_OPTION = { label: "Custom markdown", value: CUSTOM_TEMPLATE_ID };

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

const PREVIEW_CONVERTING = (
  <div className="preview-empty">
    <span aria-hidden="true">{"</>"}</span>
    <strong>Converting markdown…</strong>
  </div>
);

const PREVIEW_EMPTY = (
  <div className="preview-empty">
    <span aria-hidden="true">{"</>"}</span>
    <strong>Type some markdown to see the preview.</strong>
  </div>
);

export function MarkdownPlayground(): ReactElement {
  const [source, setSource] = useState(INITIAL_TEMPLATE.markdown);
  const [selectedTemplateId, setSelectedTemplateId] = useState(INITIAL_TEMPLATE.id);
  const [view, setView] = useState<RightPaneView>("preview");
  const [converted, setConverted] = useState<ConvertedState | undefined>(undefined);
  const deferredSource = useDeferredValue(source);
  const selectedTemplate = findMarkdownTemplate(selectedTemplateId);
  const templateOptions =
    selectedTemplateId === CUSTOM_TEMPLATE_ID
      ? [CUSTOM_TEMPLATE_OPTION, ...TEMPLATE_OPTIONS]
      : TEMPLATE_OPTIONS;

  useEffect(() => {
    // Debounce keystrokes; the cancelled flag guards the async race so only
    // the latest conversion ever reaches state. convert() is total and never
    // rejects on user markdown.
    let cancelled = false;
    const timer = setTimeout(() => {
      void convert(deferredSource).then((result) => {
        if (!cancelled) {
          startTransition(() => {
            setConverted({ result, source: deferredSource });
          });
        }
      });
    }, CONVERT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deferredSource]);

  const blocksJson = useMemo(
    () => (converted === undefined ? "" : JSON.stringify(converted.result.blocks, null, 2)),
    [converted],
  );
  const blockCount = converted?.result.blocks.length ?? 0;
  const degradations = converted?.result.degradations ?? [];
  const showPreview =
    view === "preview" ? (
      <div className={previewCanvasClass}>
        <PreviewFrame>
          <SlackPreviewChrome>
            {converted !== undefined && blockCount > 0 ? (
              <BlockKit data={converted.result.blocks} />
            ) : converted === undefined ? (
              PREVIEW_CONVERTING
            ) : (
              PREVIEW_EMPTY
            )}
          </SlackPreviewChrome>
        </PreviewFrame>
      </div>
    ) : (
      <pre className="m-0 min-h-0 flex-1 overflow-auto bg-white px-5 py-4 font-mono text-[12.5px] leading-[1.62] text-[#242326] max-md:h-[600px] max-md:flex-none">
        {blocksJson}
      </pre>
    );

  return (
    <section aria-label="Markdown playground" className={playgroundSectionClass}>
      <div className={workspaceClass}>
        <div className={workspaceSplitClass}>
          <section aria-label="Markdown editor" className={workspaceEditorPaneClass}>
            <div className={toolbarClass}>
              <div className="min-w-0">
                <Select
                  ariaLabel="Markdown template"
                  onValueChange={(next) => {
                    if (next === CUSTOM_TEMPLATE_ID) {
                      return;
                    }
                    const template = requireMarkdownTemplate(next);
                    setSelectedTemplateId(template.id);
                    setSource(template.markdown);
                  }}
                  options={templateOptions}
                  value={selectedTemplateId}
                />
              </div>
            </div>
            <Suspense fallback={<div className={editorLoadingClass}>Loading markdown editor…</div>}>
              <div className={editorHostClass}>
                <CodeMirror
                  aria-label="Markdown source"
                  basicSetup={EDITOR_SETUP}
                  extensions={EDITOR_EXTENSIONS}
                  height="100%"
                  onChange={(value) => {
                    setSource(value);
                    if (selectedTemplate?.markdown !== value) {
                      setSelectedTemplateId(CUSTOM_TEMPLATE_ID);
                    }
                  }}
                  theme="light"
                  value={source}
                />
              </div>
            </Suspense>
            <p className={editorHelpClass}>
              Converted with slackmark convert(); fallbacks are listed under the preview.
            </p>
          </section>

          <section aria-label="Block Kit output" className={workspacePreviewPaneClass}>
            <div className={toolbarClass}>
              <div>
                <span className={kickerClass}>
                  {view === "preview" ? "Preview" : "Block Kit JSON"}
                </span>
              </div>
              <div className={actionsClass}>
                <ViewToggle onValueChange={setView} value={view} />
              </div>
            </div>

            {showPreview}

            {degradations.length > 0 ? (
              <details className="border-t border-soft bg-white px-4 py-3 text-[11px] text-[#77767b]">
                <summary className="cursor-pointer font-bold">
                  {degradations.length} {degradations.length === 1 ? "fallback" : "fallbacks"}{" "}
                  applied
                </summary>
                <ul className="mt-2 grid gap-1 pl-[18px]">
                  {degradations.map((degradation, index) => (
                    <li key={`${degradation.path}-${String(index)}`}>
                      <code className="font-mono">{degradation.nodeType}</code> {degradation.from} →{" "}
                      {degradation.to} · {degradation.reason}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
        </div>
      </div>
    </section>
  );
}
