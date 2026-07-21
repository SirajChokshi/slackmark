"use client";

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FRAME_DOCUMENT =
  '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>';

export interface PreviewFrameProps {
  readonly children: ReactNode;
}

function copyStyles(targetDocument: Document): void {
  if (targetDocument.documentElement.dataset["previewStyles"] === "ready") {
    return;
  }
  const sources = document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
    'link[rel="stylesheet"], style',
  );
  for (const source of sources) {
    targetDocument.head.append(source.cloneNode(true));
  }
  targetDocument.documentElement.dataset["previewStyles"] = "ready";
}

export function PreviewFrame({ children }: PreviewFrameProps): ReactElement {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) {
      return undefined;
    }
    const synchronizeDocument = (): void => {
      const frameDocument = frame.contentDocument;
      if (frameDocument === null) {
        return;
      }
      copyStyles(frameDocument);
      frameDocument.body.className = "preview-frame-body";
      setPortalTarget(frameDocument.body);
    };
    frame.addEventListener("load", synchronizeDocument);
    synchronizeDocument();
    return () => {
      frame.removeEventListener("load", synchronizeDocument);
    };
  }, []);

  return (
    <>
      <iframe
        className="preview-frame"
        ref={frameRef}
        srcDoc={FRAME_DOCUMENT}
        title="Isolated Slack message preview"
      />
      {portalTarget === null ? null : createPortal(children, portalTarget)}
    </>
  );
}
