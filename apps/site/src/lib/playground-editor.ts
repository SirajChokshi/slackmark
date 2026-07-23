import type CodeMirrorComponent from "@uiw/react-codemirror";
import { lazy, type LazyExoticComponent } from "react";

/** Shared CodeMirror shell for both playgrounds (JSON and markdown). */
export const CodeMirror: LazyExoticComponent<typeof CodeMirrorComponent> = lazy(
  () => import("@uiw/react-codemirror"),
);

export const EDITOR_SETUP: Readonly<{
  bracketMatching: boolean;
  closeBrackets: boolean;
  foldGutter: boolean;
  highlightActiveLine: boolean;
  highlightActiveLineGutter: boolean;
  lineNumbers: boolean;
}> = Object.freeze({
  bracketMatching: true,
  closeBrackets: true,
  foldGutter: false,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  lineNumbers: true,
});
