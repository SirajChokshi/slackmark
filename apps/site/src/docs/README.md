# Site docs (MDX)

Documentation for the package homes lives here as MDX. The file tree is the
sidebar: folders become sections, files become pages.

## Layout

```text
src/docs/
  <package>/                 # react-blockkit | slackmark
    getting-started.mdx      # top-level page
    guides/
      some-guide.mdx         # section "Guides"
    reference/
      api.mdx                # section "Reference"
```

Routes:

- `/<package>/docs` → redirects to the first page (lowest `order`, then title)
- `/<package>/docs/<slug…>` → one static page per MDX file

## Frontmatter

```mdx
---
title: Getting started   # required — sidebar + <title>
order: 1                 # optional — sidebar sort (default 100)
description: Short blurb # optional — meta description
---
```

Section labels come from the folder name (`guides` → “Guides”). Prefer kebab-case
folder names; only add a `_meta` convention if that ever stops being enough.

## Adding a page

1. Drop an `.mdx` file under the right package folder (and section folder if needed).
2. Set `title` (and `order` if sort order matters).
3. Write content. Use normal Markdown; custom React components can be imported
   into the MDX file when needed.
4. Rebuild the site — `import.meta.glob` picks up new files and Waku emits a
   static path for each slug.

No route file edits are required for ordinary pages.

## Code blocks (syntax highlighting)

Fenced code blocks are highlighted at **build time** with
[Shiki](https://shiki.style/) (`@shikijs/rehype` + the pure-JS regex engine).
Token HTML is baked into the static pages — no highlighter JS ships to the
client.

Supported languages (fine-grained load in `mdx-rehype-shiki.ts`):

| Fence tag | Grammar |
| --- | --- |
| `ts` / `typescript` | TypeScript |
| `tsx` | TSX |
| `js` / `javascript` / `mjs` | JavaScript |
| `bash` / `sh` / `shell` / `zsh` | Shell |
| `json` | JSON |
| `md` / `markdown` | Markdown |
| `text` / `plaintext` / unknown | Plain text (fallback; unknown tags do not fail the build) |

Inline `` `code` `` is left unhighlighted on purpose. Theme is GitHub Light
(quiet tokens on the site panel chrome); dual-theme CSS variables for dark are
emitted for a future theme switch but unused while the site is light-only.

Each fenced `<pre>` gets a quiet icon-only copy control (`CodeBlock` client
island). Copy reads plain text from the rendered `<code>` DOM — Shiki markup
is never serialized. Inline `<code>` is unchanged.

## Code block meta

Everything after the language tag is *meta*: build metadata that never reaches
the reader's clipboard. Two keys render:

| Key | Effect |
| --- | --- |
| `title="post.ts"` | Filename header above the block |
| `source="packages/…/foo.ts"` | Adds a **Full file** link to that path on GitHub |

## Verifying snippets

`pnpm check:node-doc-snippets` walks every page under `src/docs/` and every
`packages/*/README.md`, and requires each fence tagged with a TypeScript or
JavaScript grammar from the table above to declare how it is checked. Untagged
fences are rejected, since an untagged fence still renders but hides from every
tier — tag prose output `text`.

Both sets are discovered rather than listed, so a new page or a new package
cannot arrive unverified. The exemptions are `react-blockkit/` and the
`react-renderer` README, named in the script with the reason.

| Label | Guarantee |
| --- | --- |
| `snippet=compile` | Synthesized into a standalone `.mts` and typechecked. Use for short, self-contained snippets. |
| `snippet=excerpt source="…" region="…"` | Byte-compared against a `// #region …` span of a real file the owning package already typechecks (and often executes). Strongest tier. |
| `snippet=fragment note="…"` | Exempt. The note is required, so every exemption is written down. |

Prefer `excerpt` for anything long enough that a reader would want the whole
program: the file is the source of truth, the page shows one slice of it, and
the **Full file** link carries the reader to the rest. Editing the file without
updating the page fails CI; `pnpm check:node-doc-snippets --fix` resyncs the
page from the file.

Example programs live in `packages/*/examples/` and are typechecked by their
package's `typecheck` script under the repo's full strict config. The two that
run without credentials are executed by `example:smoke` in CI.
