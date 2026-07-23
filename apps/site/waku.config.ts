import mdx from "@mdx-js/rollup";
import tailwindcss from "@tailwindcss/vite";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import { defineConfig } from "waku/config";

export default defineConfig({
  vite: {
    plugins: [
      {
        enforce: "pre",
        ...mdx({
          jsxImportSource: "react",
          remarkPlugins: [remarkGfm, remarkFrontmatter, remarkMdxFrontmatter],
        }),
      },
      tailwindcss(),
    ],
  },
});
