import mdx from "@mdx-js/rollup";
import tailwindcss from "@tailwindcss/vite";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { defineConfig } from "waku/config";
import { rehypeDocsShiki } from "./mdx-rehype-shiki.js";

export default defineConfig({
  vite: {
    plugins: [
      {
        enforce: "pre",
        ...mdx({
          jsxImportSource: "react",
          remarkPlugins: [remarkGfm, remarkFrontmatter, remarkMdxFrontmatter],
          rehypePlugins: [rehypeSlug, rehypeDocsShiki],
        }),
      },
      tailwindcss(),
    ],
  },
});
