/** Shared Tailwind class strings for site chrome (layout, playground panels, toolbars, status). */

/** Centered page gutters — header inner row and main content share this recipe. */
export const siteContainerClass = "mx-auto w-full max-w-7xl px-5";

/** Shared Base UI popup shell; control-specific sizing and semantics stay with each caller. */
export const popupChromeClass: string =
  "origin-[var(--transform-origin)] overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[0_10px_28px_rgba(29,28,29,0.12)] outline-none transition-[transform,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0";

/**
 * Sticky site header shell: stays in document flow, pins to the viewport top,
 * and keeps an opaque white row so scrolling content never bleeds through.
 * z-40 sits above page content; package-switcher / select portals use z-[100].
 * Block height matches `--site-header-block` below (fade is absolute and out of flow).
 */
export const siteHeaderClass = "relative sticky top-0 z-40 bg-white py-3.5";

/**
 * Short white fade curtain below the header row (~36px). pointer-events-none so
 * it never blocks clicks, focus, selection, or sidebar/anchor targets.
 * Solid near the row → transparent — a mask, not a shadow or fog bank.
 */
export const siteHeaderFadeClass =
  "pointer-events-none absolute inset-x-0 top-full h-9 bg-gradient-to-b from-white from-[28%] via-white/50 via-[62%] to-transparent";

/**
 * Desktop docs layout grid + sidebar vertical-anchor tokens.
 *
 * Single source of truth for the sidebar sticky offset:
 *   --docs-sidebar-top = --site-header-block + --docs-pad-top
 *
 * Sticky `top` must equal the sidebar's initial viewport Y (header block height
 * + grid padding-top). A smaller sticky top (e.g. legacy `top-6` / `top-16`)
 * lets the aside travel upward before sticking — do not reintroduce those.
 *
 * --site-header-block tracks SiteShell header chrome (py-3.5 + switcher row;
 * measured 61.5px). Sticky header + absolute fade keep the same in-flow block
 * height, so this token still anchors the TOC at a constant initial Y.
 *
 * Column/gap scale by breakpoint so tablet/smaller-desktop content can breathe:
 *   md–lg: 176px sidebar + 32px gap
 *   lg+:   220px sidebar + 48px gap (prior desktop recipe)
 */
export const docsLayoutGridClass =
  "grid gap-8 py-8 md:grid-cols-[176px_minmax(0,1fr)] md:gap-8 md:pb-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12 [--docs-pad-top:2.5rem] [--site-header-block:61.5px] [--docs-sidebar-top:calc(var(--site-header-block)+var(--docs-pad-top))] md:pt-[var(--docs-pad-top)]";

/**
 * Desktop docs sidebar: sticky at the shared anchor, height-bounded with
 * internal scroll so short viewports can still reach lower nav entries.
 * Mobile keeps the disclosure pattern (no sticky).
 */
export const docsSidebarClass =
  "md:sticky md:top-[var(--docs-sidebar-top)] md:self-start md:max-h-[calc(100svh-var(--docs-sidebar-top))] md:overflow-y-auto";

export const playgroundSectionClass =
  "flex h-[720px] max-h-[720px] w-full flex-col overflow-hidden bg-white pb-4 max-sm:pb-2";

const panelClass =
  "min-w-0 overflow-hidden rounded-[20px] border border-line bg-white max-md:rounded-[14px]";

/** One card wrapping editor + preview; panes split by a hairline divider. */
export const workspaceClass: string = `${panelClass} min-h-0 flex-1`;

export const workspaceSplitClass =
  "grid h-full min-h-0 grid-cols-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1";

export const workspaceEditorPaneClass =
  "editor-panel flex min-h-0 min-w-0 flex-col overflow-hidden border-b border-soft md:border-r md:border-b-0";

export const workspacePreviewPaneClass = "flex min-h-0 min-w-0 flex-col overflow-hidden";

/** Flex fill wrapper around CodeMirror so the scroller tracks pane height. */
export const editorHostClass = "editor-host min-h-0 flex-1";

export const toolbarClass =
  "flex min-h-[62px] shrink-0 items-center justify-between border-b border-soft px-4 py-2.5 max-sm:px-3";

export const kickerClass = "block text-[13px] font-extrabold";

export const actionsClass = "flex items-center gap-2";

export const actionStatusClass =
  "inline-flex max-w-[260px] items-center gap-1.5 overflow-hidden rounded-full bg-[#e8f5fa] px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap text-[#1264a3] text-ellipsis max-sm:max-w-[170px]";

export const editorHelpClass =
  "m-0 min-h-[42px] shrink-0 overflow-hidden border-t border-soft px-4 py-3 text-[11px] whitespace-nowrap text-[#77767b] text-ellipsis";

export const editorErrorClass =
  "m-0 min-h-[42px] shrink-0 overflow-hidden border-t border-soft px-4 py-3 text-[11px] whitespace-nowrap text-[#b41449] text-ellipsis";

export const editorLoadingClass =
  "grid min-h-0 flex-1 place-items-center bg-[#fafafa] font-mono text-xs text-[#77767b]";

export const previewCanvasClass = "flex min-h-0 flex-1 overflow-hidden bg-white";

export const previewFrameClass = "block h-full min-h-0 w-full flex-1 border-0 bg-white";
