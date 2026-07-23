# Site docs (MDX)

Documentation for the package homes lives here as MDX. The file tree is the
sidebar: folders become sections, files become pages.

## Layout

```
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
