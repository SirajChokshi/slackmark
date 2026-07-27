import type { ComponentType, ReactElement, ReactNode } from "react";
import { CodeBlock } from "./code-block.js";

type MdxChildProps = {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly href?: string;
  /** Set by `rehype-slug`, so in-page anchor links have a target. */
  readonly id?: string;
  /** Set by the `docs-meta` Shiki transformer from the fence's `title="…"`. */
  readonly "data-title"?: string;
  /** Set by the `docs-meta` Shiki transformer from the fence's `source="…"`. */
  readonly "data-source"?: string;
};

function Heading({
  as: Tag,
  className,
  children,
  id,
}: {
  readonly as: "h1" | "h2" | "h3" | "h4";
  readonly className: string;
  readonly children?: ReactNode;
  readonly id?: string | undefined;
}): ReactElement {
  return (
    <Tag className={className} id={id}>
      {children}
    </Tag>
  );
}

export const mdxComponents: Record<string, ComponentType<MdxChildProps>> = {
  h1: ({ children, id }) => (
    <Heading
      as="h1"
      className="font-display m-0 text-3xl font-[650] tracking-tight text-ink lg:text-4xl"
      id={id}
    >
      {children}
    </Heading>
  ),
  h2: ({ children, id }) => (
    <Heading as="h2" className="mt-10 mb-3 text-base font-bold tracking-tight text-ink" id={id}>
      {children}
    </Heading>
  ),
  h3: ({ children, id }) => (
    <Heading as="h3" className="mt-8 mb-2 text-sm font-bold tracking-tight text-ink" id={id}>
      {children}
    </Heading>
  ),
  h4: ({ children, id }) => (
    <Heading as="h4" className="mt-6 mb-2 text-xs font-bold tracking-tight text-ink" id={id}>
      {children}
    </Heading>
  ),
  p: ({ children }) => <p className="mt-3 mb-0 text-base leading-relaxed text-muted">{children}</p>,
  a: ({ children, href }) => (
    <a
      className="text-ink underline decoration-soft underline-offset-2 hover:decoration-ink"
      href={href}
      rel={href?.startsWith("http") ? "noreferrer" : undefined}
      target={href?.startsWith("http") ? "_blank" : undefined}
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="mt-3 mb-0 grid list-disc gap-2 pl-5 text-base text-ink/90">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-3 mb-0 grid list-decimal gap-2 pl-5 text-base text-ink/90">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="mt-4 mb-0 border-l-2 border-soft pl-4 text-base text-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-10 border-0 border-t border-soft" />,
  table: ({ children }) => (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm text-ink">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="border-b border-soft text-muted">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-b border-soft/80 align-top">{children}</tr>,
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold whitespace-nowrap first:pl-0 last:pr-0">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 text-muted first:pl-0 last:pr-0">{children}</td>,
  pre: (props) => (
    <CodeBlock
      className={props.className}
      source={props["data-source"]}
      title={props["data-title"]}
    >
      {props.children}
    </CodeBlock>
  ),
  code: ({ children, className }) => {
    // Block fences keep `language-*` (via Shiki addLanguageClass); inline stays plain.
    const isBlock = typeof className === "string" && className.includes("language-");
    if (isBlock) {
      return (
        <code className={className ? `font-mono text-sm ${className}` : "font-mono text-sm"}>
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-panel px-1.5 py-0.5 font-mono text-sm text-ink">{children}</code>
    );
  },
};
