import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/**
 * Build-time docs highlighter: fine-grained langs/themes + JS regex engine
 * (no Oniguruma WASM). Only runs in the MDX/Vite transform — never shipped
 * to the client.
 *
 * Languages match the current docs corpus (ts/tsx/bash/json/markdown) plus
 * Shiki's built-in `text` fallback for unknown fences.
 */
const docsHighlighter = await createHighlighterCore({
  themes: [
    import("@shikijs/themes/github-light"),
    import("@shikijs/themes/github-dark"),
  ],
  langs: [
    import("@shikijs/langs/typescript"),
    import("@shikijs/langs/tsx"),
    import("@shikijs/langs/shellscript"),
    import("@shikijs/langs/json"),
    import("@shikijs/langs/markdown"),
  ],
  engine: createJavaScriptRegexEngine(),
});

/** Dual-theme CSS-variable output; light is default (site is light-only today). */
const rehypeShikiOptions = {
  themes: {
    light: "github-light",
    dark: "github-dark",
  },
  defaultColor: "light",
  fallbackLanguage: "text",
  addLanguageClass: true,
} as const;

export function rehypeDocsShiki(): ReturnType<typeof rehypeShikiFromHighlighter> {
  return rehypeShikiFromHighlighter(docsHighlighter, rehypeShikiOptions);
}
