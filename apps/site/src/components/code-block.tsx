"use client";

import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  COPY_FEEDBACK_MS,
  copyButtonLabel,
  extractCodePlainText,
  writeClipboardText,
  type CopyFeedback,
} from "./code-block-copy.js";

export interface CodeBlockProps {
  readonly children?: ReactNode;
  readonly className?: string | undefined;
}

const preShellClass =
  "docs-pre mb-0 overflow-x-auto rounded-lg border border-soft bg-panel px-4 py-3 pr-12 font-mono text-[13px] leading-relaxed text-ink";

const buttonIdleClass =
  "absolute top-2 right-2 z-10 grid size-8 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted/55 transition-colors hover:bg-[#eeedf0] hover:text-ink focus-visible:bg-[#eeedf0] focus-visible:text-ink";

const buttonCopiedClass =
  "absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-md border-0 bg-transparent text-[#176b49]";

const buttonFailedClass =
  "absolute top-2 right-2 z-10 grid size-8 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-[#eeedf0] hover:text-ink focus-visible:bg-[#eeedf0] focus-visible:text-ink";

function buttonClass(feedback: CopyFeedback): string {
  switch (feedback) {
    case "copied":
      return buttonCopiedClass;
    case "failed":
      return buttonFailedClass;
    case "idle":
      return buttonIdleClass;
    default: {
      const _exhaustive: never = feedback;
      return _exhaustive;
    }
  }
}

/**
 * Docs fenced code block: preserves Shiki's `<pre.shiki>` + token spans and
 * adds a quiet icon-only copy control (client island).
 */
export function CodeBlock({ children, className }: CodeBlockProps): ReactElement {
  const preRef = useRef<HTMLPreElement>(null);
  const [feedback, setFeedback] = useState<CopyFeedback>("idle");

  useEffect(() => {
    if (feedback === "idle") {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setFeedback("idle");
    }, COPY_FEEDBACK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);

  const label = copyButtonLabel(feedback);

  return (
    <div className="relative mt-4">
      <button
        aria-label={label}
        className={buttonClass(feedback)}
        onClick={() => {
          void (async () => {
            const pre = preRef.current;
            if (pre === null) {
              setFeedback("failed");
              return;
            }
            const text = extractCodePlainText(pre);
            const ok = await writeClipboardText(text);
            setFeedback(ok ? "copied" : "failed");
          })();
        }}
        title={label}
        type="button"
      >
        <HugeiconsIcon
          altIcon={Tick02Icon}
          aria-hidden="true"
          color="currentColor"
          icon={Copy01Icon}
          showAlt={feedback === "copied"}
          size={16}
          strokeWidth={1.75}
        />
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback === "idle" ? "" : label}
      </span>
      <pre className={className ? `${preShellClass} ${className}` : preShellClass} ref={preRef}>
        {children}
      </pre>
    </div>
  );
}
