"use client";

import { Copy01Icon, LinkSquare02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { REPOSITORY_URL } from "../lib/site-packages.js";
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

const preShellClass =
  "docs-pre mb-0 overflow-x-auto rounded-lg border border-soft bg-panel px-4 py-3 pr-12 font-mono text-sm leading-relaxed text-ink";

const headedPreShellClass =
  "docs-pre mb-0 overflow-x-auto rounded-b-lg border border-t-0 border-soft bg-panel px-4 py-3 font-mono text-sm leading-relaxed text-ink";

const buttonBase = "grid size-8 place-items-center rounded-md border-0 bg-transparent";
const buttonHover =
  "cursor-pointer transition-colors hover:bg-[#eeedf0] hover:text-ink focus-visible:bg-[#eeedf0] focus-visible:text-ink";

function buttonClass(feedback: CopyFeedback, floating: boolean): string {
  const position = floating ? "absolute top-2 right-2 z-10 " : "-mr-2 ";
  switch (feedback) {
    case "copied":
      return `${position}${buttonBase} text-[#176b49]`;
    case "failed":
      return `${position}${buttonBase} ${buttonHover} text-muted`;
    case "idle":
      return `${position}${buttonBase} ${buttonHover} text-muted/55`;
    default: {
      const exhaustive: never = feedback;
      return exhaustive;
    }
  }
}

/**
 * Header strip above a fence. `title` alone names the file the snippet belongs
 * in. `source` marks the block as one region of a longer compiled program and
 * links that program, so the complete version is one click away instead of
 * inline — and so a reader can tell an excerpt from a whole file at a glance.
 */
function CodeBlockHeader({
  title,
  source,
  children,
}: {
  readonly title: string;
  readonly source: string | undefined;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className="flex items-center justify-between gap-3 rounded-t-lg border border-b-0 border-soft bg-panel px-4 py-1.5 text-xs">
      <span className="truncate font-mono text-muted">
        {title}
        {source === undefined ? null : <span className="not-italic"> · excerpt</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {source === undefined ? null : (
          <a
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-ink/70 transition-colors hover:bg-[#eeedf0] hover:text-ink"
            href={`${REPOSITORY_URL}/blob/main/${source}`}
            rel="noreferrer"
            target="_blank"
          >
            View on GitHub
            <HugeiconsIcon
              aria-hidden="true"
              color="currentColor"
              icon={LinkSquare02Icon}
              size={12}
              strokeWidth={2}
            />
          </a>
        )}
        {children}
      </span>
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
  const headed = title !== undefined;

  const copyButton = (
    <button
      aria-label={label}
      className={buttonClass(feedback, !headed)}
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
  );

  const shellClass = headed ? headedPreShellClass : preShellClass;

  return (
    <div className="mt-4">
      {headed ? (
        <CodeBlockHeader source={source} title={title}>
          {copyButton}
        </CodeBlockHeader>
      ) : null}
      <div className="relative">
        {headed ? null : copyButton}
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
