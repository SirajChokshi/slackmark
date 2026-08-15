import * as stylex from "@stylexjs/stylex";
import { useRef, type ReactElement, type ReactNode } from "react";

import { CopyIcon } from "../icons.js";
import { styles } from "../styles.js";

/**
 * Display names for common fence identifiers, matching the Builder's code
 * panel header ("js" renders as "JavaScript"). Unknown identifiers show
 * verbatim rather than inventing a caption.
 */
const CODE_LANGUAGE_LABELS: Readonly<Record<string, string>> = {
  bash: "Shell",
  c: "C",
  cpp: "C++",
  cs: "C#",
  csharp: "C#",
  css: "CSS",
  go: "Go",
  html: "HTML",
  java: "Java",
  javascript: "JavaScript",
  js: "JavaScript",
  json: "JSON",
  jsx: "JavaScript",
  kotlin: "Kotlin",
  markdown: "Markdown",
  md: "Markdown",
  objc: "Objective-C",
  php: "PHP",
  py: "Python",
  python: "Python",
  rb: "Ruby",
  ruby: "Ruby",
  rs: "Rust",
  rust: "Rust",
  sh: "Shell",
  shell: "Shell",
  sql: "SQL",
  swift: "Swift",
  ts: "TypeScript",
  tsx: "TypeScript",
  typescript: "TypeScript",
  yaml: "YAML",
  yml: "YAML",
  zsh: "Shell",
};

function codeLanguageLabel(language: string | undefined): string | undefined {
  if (language === undefined || language === "") {
    return undefined;
  }
  return CODE_LANGUAGE_LABELS[language.toLowerCase()] ?? language;
}

interface CodePanelProps {
  readonly bordered?: boolean;
  readonly children: ReactNode;
  readonly language: string | undefined;
  /** Builder goldens: 12px below the panel in markdown, 16px in rich_text. */
  readonly spacing?: "markdown" | "richText";
}

/**
 * Builder code panel: language caption, copy affordance, then the code.
 * Shared by markdown fences and rich_text_preformatted blocks that carry a
 * language; the copy button reads the rendered code so both string and
 * inline-element children copy exactly what is visible.
 */
export function CodePanel({
  bordered = false,
  children,
  language,
  spacing = "markdown",
}: CodePanelProps): ReactElement {
  const label = codeLanguageLabel(language);
  const preRef = useRef<HTMLPreElement | null>(null);
  return (
    <div
      {...stylex.props(
        styles.codePanel,
        spacing === "richText" && styles.codePanelRichText,
        bordered && styles.richBorder,
      )}
    >
      <div {...stylex.props(styles.codePanelHeader)}>
        {label === undefined ? null : (
          <span {...stylex.props(styles.codePanelLanguage)}>{label}</span>
        )}
        <button
          {...stylex.props(styles.codePanelCopy)}
          aria-label="Copy code"
          onClick={() => {
            const text = preRef.current?.textContent ?? "";
            void navigator.clipboard?.writeText(text).catch(() => undefined);
          }}
          type="button"
        >
          <CopyIcon size={14} />
        </button>
      </div>
      <pre {...stylex.props(styles.codePanelPre)} data-language={language} ref={preRef}>
        {children}
      </pre>
    </div>
  );
}
