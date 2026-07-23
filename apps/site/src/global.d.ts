declare module "*.css";
declare module "*.css?inline" {
  const css: string;
  export default css;
}

interface ImportMeta {
  readonly glob: <T = unknown>(
    pattern: string,
    options?: {
      readonly eager?: boolean;
      readonly query?: string;
      readonly import?: string;
    },
  ) => Record<string, T>;
}

declare module "*.mdx" {
  import type { ComponentType, ReactNode } from "react";

  export interface MDXProps {
    readonly components?: Record<string, ComponentType<Record<string, unknown>>>;
    readonly children?: ReactNode;
  }

  export const frontmatter: {
    readonly title: string;
    readonly order?: number;
    readonly description?: string;
  };

  const MDXContent: ComponentType<MDXProps>;
  export default MDXContent;
}
