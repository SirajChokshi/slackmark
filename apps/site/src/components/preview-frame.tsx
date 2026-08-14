"use client";

import blockKitStyles from "react-blockkit/styles.css?inline";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { previewFrameClass } from "./chrome.js";

const FRAME_DOCUMENT =
  '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>';

/** Preview chrome only — do not pull Tailwind into the iframe (its layers stomp StyleX). */
const PREVIEW_CHROME_CSS = `
.preview-frame-body {
  min-width: 0;
  margin: 0;
  padding: 20px;
  background: white;
  color: #1d1c1d;
  font-family: Slack-Lato, Slack-Fractions, appleLogo, ui-sans-serif, sans-serif;
  font-size: 15px;
  line-height: 22px;
}

.slack-message {
  display: flex;
  gap: 8px;
  width: 100%;
  max-width: 624px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: white;
}

.app-avatar {
  display: grid;
  grid-template-columns: repeat(2, 17px);
  grid-template-rows: repeat(2, 17px);
  flex: 0 0 auto;
  gap: 2px;
  width: 36px;
  height: 36px;
  transform: rotate(-8deg);
}

.app-avatar span {
  border-radius: 6px;
}

.app-avatar span:nth-child(1) { background: #36c5f0; }
.app-avatar span:nth-child(2) { background: #2eb67d; }
.app-avatar span:nth-child(3) { background: #e01e5a; }
.app-avatar span:nth-child(4) { background: #ecb22e; }

.message-body {
  flex: 1;
  min-width: 0;
  max-width: 580px;
}

.message-body [data-block-kit-root] {
  width: 100%;
  background: transparent;
}

.message-meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  height: 22px;
  margin: 0;
  color: #616061;
  font-size: 12px;
  line-height: 22px;
}

.message-meta strong {
  color: #1d1c1d;
  font-size: 15px;
  font-weight: 700;
}

.app-badge {
  padding: 0 3px;
  border-radius: 3px;
  background: #eeeef0;
  color: #5e5d60;
  font-size: 10px;
  font-weight: 800;
  line-height: 16px;
}

.preview-empty {
  display: grid;
  place-items: center;
  min-height: 320px;
  color: #5e5d60;
  text-align: center;
}

.preview-empty > span {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  margin-bottom: 12px;
  border: 1px solid #d8d8dd;
  border-radius: 16px;
  background: #f6f6f7;
  color: #4a154b;
  font-family: monospace;
  font-weight: 800;
}

.preview-frame-body:has([data-theme="dark"]) {
  background: #1a1d21;
  color: #d1d2d3;
}

.preview-frame-body:has([data-theme="dark"]) .slack-message {
  background: #1a1d21;
}

.preview-frame-body:has([data-theme="dark"]) .message-meta {
  color: #ababad;
}

.preview-frame-body:has([data-theme="dark"]) .message-meta strong {
  color: #d1d2d3;
}

.preview-frame-body:has([data-theme="dark"]) .app-badge {
  background: #35373b;
  color: #b9babd;
}

.preview-frame-body:has([data-theme="dark"]) .preview-empty {
  color: #ababad;
}

.preview-frame-body:has([data-theme="dark"]) .preview-empty > span {
  border-color: #35373b;
  background: #222529;
  color: #d1d2d3;
}

@media (max-width: 560px) {
  .preview-frame-body {
    padding: 14px;
  }
}
`;

export interface PreviewFrameProps {
  readonly children: ReactNode;
}

/** Returns false when the iframe document is mid-swap (documentElement/head null). */
function mountPreviewStyles(targetDocument: Document): boolean {
  const root = targetDocument.documentElement;
  const head = targetDocument.head;
  if (root === null || head === null) {
    return false;
  }
  if (root.dataset["previewStyles"] === "ready") {
    return true;
  }
  const style = targetDocument.createElement("style");
  style.setAttribute("data-preview-styles", "blockkit");
  style.textContent = `${blockKitStyles}\n${PREVIEW_CHROME_CSS}`;
  head.append(style);
  root.dataset["previewStyles"] = "ready";
  return true;
}

export function PreviewFrame({ children }: PreviewFrameProps): ReactElement {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) {
      return undefined;
    }
    let cancelled = false;
    const synchronizeDocument = (): void => {
      if (cancelled) {
        return;
      }
      const frameDocument = frame.contentDocument;
      // contentDocument / documentElement / body can be null while srcDoc re-inits.
      // Bail out; the load listener retries once the document is ready.
      if (frameDocument === null) {
        return;
      }
      if (!mountPreviewStyles(frameDocument)) {
        return;
      }
      const body = frameDocument.body;
      if (body === null) {
        return;
      }
      body.className = "preview-frame-body";
      if (!cancelled) {
        setPortalTarget(body);
      }
    };
    frame.addEventListener("load", synchronizeDocument);
    synchronizeDocument();
    return () => {
      cancelled = true;
      frame.removeEventListener("load", synchronizeDocument);
    };
  }, []);

  return (
    <>
      <iframe
        className={previewFrameClass}
        ref={frameRef}
        srcDoc={FRAME_DOCUMENT}
        title="Isolated Slack message preview"
      />
      {portalTarget === null ? null : createPortal(children, portalTarget)}
    </>
  );
}
