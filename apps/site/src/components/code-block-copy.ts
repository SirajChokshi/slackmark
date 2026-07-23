/** Feedback shown after a copy attempt. */
export type CopyFeedback = "idle" | "copied" | "failed";

/** How long success/failure feedback stays before resetting. */
export const COPY_FEEDBACK_MS = 1800;

export type ClipboardWriter = (text: string) => Promise<void>;

type CodeHost = {
  readonly querySelector: (selectors: string) => { readonly textContent: string | null } | null;
};

/**
 * Plain text from a fenced `<pre>`'s nested `<code>`, matching the rendered
 * source (including intentional trailing newlines). Empty when no `<code>`.
 */
export function extractCodePlainText(pre: CodeHost): string {
  const code = pre.querySelector("code");
  if (code === null) {
    return "";
  }
  return code.textContent ?? "";
}

export function copyButtonLabel(feedback: CopyFeedback): string {
  switch (feedback) {
    case "idle":
      return "Copy code";
    case "copied":
      return "Copied";
    case "failed":
      return "Copy failed";
    default: {
      const _exhaustive: never = feedback;
      return _exhaustive;
    }
  }
}

async function defaultClipboardWriter(text: string): Promise<void> {
  if (typeof navigator === "undefined" || navigator.clipboard?.writeText === undefined) {
    throw new Error("clipboard unavailable");
  }
  await navigator.clipboard.writeText(text);
}

/**
 * Last-resort copy for environments where `navigator.clipboard` is missing
 * (non-secure contexts). Kept intentionally tiny — not a general clipboard API.
 */
function tryExecCommandCopy(text: string): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

/** Copy plain text; returns whether the OS clipboard was updated. */
export async function writeClipboardText(
  text: string,
  writer: ClipboardWriter = defaultClipboardWriter,
): Promise<boolean> {
  try {
    await writer(text);
    return true;
  } catch {
    return tryExecCommandCopy(text);
  }
}
