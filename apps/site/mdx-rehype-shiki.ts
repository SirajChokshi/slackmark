import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/**
 * Build-time docs highlighter: fine-grained langs/themes + JS regex engine
 * (no Oniguruma WASM). Only runs in the MDX/Vite transform — never shipped
 * to the client.
 *
 * Languages match the current docs corpus (ts/tsx/js/bash/json/markdown) plus
 * Shiki's built-in `text` fallback for unknown fences.
 */
const docsHighlighter = await createHighlighterCore({
  themes: [import("@shikijs/themes/github-light"), import("@shikijs/themes/github-dark")],
  langs: [
    import("@shikijs/langs/typescript"),
    import("@shikijs/langs/tsx"),
    import("@shikijs/langs/javascript"),
    import("@shikijs/langs/shellscript"),
    import("@shikijs/langs/json"),
    import("@shikijs/langs/markdown"),
  ],
  engine: createJavaScriptRegexEngine(),
});

const TITLE_RE = /\btitle="([^"]+)"/u;
const SOURCE_RE = /\bsource="([^"]+)"/u;

/**
 * Fence meta is dropped by rehype-shiki, but the docs use it for two things the
 * reader needs: the filename a snippet belongs in, and the repository path of
 * the complete program an excerpt was taken from. Forward both onto the `<pre>`
 * so `CodeBlock` can render a header. Verifier labels (`snippet=…`) are
 * deliberately *not* forwarded — they are build metadata, not reader content.
 */
const metaToDataAttributes = {
  name: "docs-meta",
  pre(node: { properties: Record<string, unknown> }): void {
    // oxlint-disable-next-line no-underscore-dangle -- `__raw` is Shiki's own field name.
    const raw = (this as { options: { meta?: { __raw?: string } } }).options.meta?.__raw ?? "";
    const title = TITLE_RE.exec(raw)?.[1];
    const source = SOURCE_RE.exec(raw)?.[1];
    if (title !== undefined) {
      node.properties["data-title"] = title;
    }
    if (source !== undefined) {
      node.properties["data-source"] = source;
    }
  },
};

/** Dual-theme CSS-variable output; light is default (site is light-only today). */
const rehypeShikiOptions = {
  themes: {
    light: "github-light",
    dark: "github-dark",
  },
  defaultColor: "light",
  fallbackLanguage: "text",
  addLanguageClass: true,
  transformers: [metaToDataAttributes],
} as const;

export function rehypeDocsShiki(): ReturnType<typeof rehypeShikiFromHighlighter> {
  return rehypeShikiFromHighlighter(docsHighlighter, rehypeShikiOptions);
}
