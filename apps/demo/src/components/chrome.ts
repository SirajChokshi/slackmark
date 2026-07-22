/** Shared Tailwind class strings for playground chrome (panels, toolbars, status). */

export const panelClass =
  "min-w-0 overflow-hidden rounded-[20px] border border-line bg-white max-md:rounded-[14px]";

/** One card wrapping editor + preview; panes split by a hairline divider. */
export const workspaceClass: string = panelClass;

export const workspaceSplitClass = "grid min-h-[62vh] grid-cols-1 md:grid-cols-2";

export const workspaceEditorPaneClass =
  "editor-panel flex min-h-[62vh] min-w-0 flex-col border-b border-soft md:border-r md:border-b-0";

export const workspacePreviewPaneClass = "flex min-h-[62vh] min-w-0 flex-col";

/** Flex fill wrapper around CodeMirror so the scroller tracks pane height. */
export const editorHostClass = "editor-host min-h-0 flex-1";

export const toolbarClass =
  "flex min-h-[62px] items-center justify-between border-b border-soft px-4 py-2.5 max-sm:px-3";

export const kickerClass = "block text-[13px] font-extrabold";

export const actionsClass = "flex items-center gap-2";

export const actionStatusClass =
  "inline-flex max-w-[260px] items-center gap-1.5 overflow-hidden rounded-full bg-[#e8f5fa] px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap text-[#1264a3] text-ellipsis max-sm:max-w-[170px]";

export const editorHelpClass =
  "m-0 min-h-[42px] overflow-hidden border-t border-soft px-4 py-3 text-[11px] whitespace-nowrap text-[#77767b] text-ellipsis";

export const editorErrorClass =
  "m-0 min-h-[42px] overflow-hidden border-t border-soft px-4 py-3 text-[11px] whitespace-nowrap text-[#b41449] text-ellipsis";

export const editorLoadingClass =
  "grid min-h-0 flex-1 place-items-center bg-[#fafafa] font-mono text-xs text-[#77767b]";

export const previewCanvasClass = "flex min-h-0 flex-1 bg-white";

export const previewFrameClass =
  "block h-full min-h-[560px] w-full flex-1 border-0 bg-white max-md:h-[600px]";
