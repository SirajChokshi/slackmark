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
  /** Filename this snippet belongs in, from the fence's `title="…"` meta. */
  readonly title?: string | undefined;
  /** Repository path of the complete program an excerpt was taken from. */
  readonly source?: string | undefined;
}

const REPOSITORY_BLOB = "https://github.com/SirajChokshi/slackmark/blob/main";

const preShellClass =
  "docs-pre mb-0 overflow-x-auto rounded-lg border border-soft bg-panel px-4 py-3 pr-12 font-mono text-sm leading-relaxed text-ink";

const headedPreShellClass =
  "docs-pre mb-0 overflow-x-auto rounded-b-lg border border-t-0 border-soft bg-panel px-4 py-3 pr-12 font-mono text-sm leading-relaxed text-ink";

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
      const exhaustive: never = feedback;
      return exhaustive;
    }
  }
}

/**
 * Header strip above a fence. `title` alone names the file the snippet belongs
 * in; `source` additionally links the complete, compiled program the excerpt
 * was lifted from, so the full version is one click away instead of inline.
 */
function CodeBlockHeader({
  title,
  source,
}: {
  readonly title: string;
  readonly source: string | undefined;
}): ReactElement {
  return (
    <div className="flex items-center justify-between gap-3 rounded-t-lg border border-b-0 border-soft bg-panel px-4 py-2 text-xs">
      <span className="font-mono text-muted">{title}</span>
      {source === undefined ? null : (
        <a
          className="shrink-0 text-muted underline decoration-soft underline-offset-2 hover:text-ink hover:decoration-ink"
          href={`${REPOSITORY_BLOB}/${source}`}
          rel="noreferrer"
          target="_blank"
        >
          Full file
        </a>
      )}
    </div>
  );
}

/**
 * Docs fenced code block: preserves Shiki's `<pre.shiki>` + token spans and
 * adds a quiet icon-only copy control (client island).
 */
export function CodeBlock({ children, className, source, title }: CodeBlockProps): ReactElement {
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
  const heading = title === undefined ? null : <CodeBlockHeader source={source} title={title} />;

  const shellClass = heading === null ? preShellClass : headedPreShellClass;

  return (
    <div className="mt-4">
      {heading}
      <div className="relative">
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
        <pre className={className ? `${shellClass} ${className}` : shellClass} ref={preRef}>
          {children}
        </pre>
      </div>
    </div>
  );
}
