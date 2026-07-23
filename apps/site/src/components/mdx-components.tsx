import type { ComponentType, ReactElement, ReactNode } from "react";

type MdxChildProps = {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly href?: string;
};

function Heading({
  as: Tag,
  className,
  children,
}: {
  readonly as: "h1" | "h2" | "h3" | "h4";
  readonly className: string;
  readonly children?: ReactNode;
}): ReactElement {
  return <Tag className={className}>{children}</Tag>;
}

export const mdxComponents: Record<string, ComponentType<MdxChildProps>> = {
  h1: ({ children }) => (
    <Heading
      as="h1"
      className="font-display m-0 text-[clamp(1.8rem,3.5vw,2.4rem)] font-[650] tracking-tight text-ink"
    >
      {children}
    </Heading>
  ),
  h2: ({ children }) => (
    <Heading as="h2" className="mt-10 mb-3 text-[15px] font-bold tracking-tight text-ink">
      {children}
    </Heading>
  ),
  h3: ({ children }) => (
    <Heading as="h3" className="mt-8 mb-2 text-[14px] font-bold tracking-tight text-ink">
      {children}
    </Heading>
  ),
  h4: ({ children }) => (
    <Heading as="h4" className="mt-6 mb-2 text-[13px] font-bold tracking-tight text-ink">
      {children}
    </Heading>
  ),
  p: ({ children }) => (
    <p className="mt-3 mb-0 text-[15px] leading-relaxed text-muted">{children}</p>
  ),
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
    <ul className="mt-3 mb-0 grid list-disc gap-2 pl-5 text-[15px] text-ink/90">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-3 mb-0 grid list-decimal gap-2 pl-5 text-[15px] text-ink/90">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="mt-4 mb-0 border-l-2 border-soft pl-4 text-[15px] text-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-10 border-0 border-t border-soft" />,
  table: ({ children }) => (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-left text-[14px] text-ink">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="border-b border-soft text-muted">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-b border-soft/80 align-top">{children}</tr>,
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold whitespace-nowrap first:pl-0 last:pr-0">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 text-muted first:pl-0 last:pr-0">{children}</td>,
  pre: ({ children, className }) => {
    const shell =
      "docs-pre mt-4 mb-0 overflow-x-auto rounded-lg border border-soft bg-panel px-4 py-3 font-mono text-[13px] leading-relaxed text-ink";
    return <pre className={className ? `${shell} ${className}` : shell}>{children}</pre>;
  },
  code: ({ children, className }) => {
    // Block fences keep `language-*` (via Shiki addLanguageClass); inline stays plain.
    const isBlock = typeof className === "string" && className.includes("language-");
    if (isBlock) {
      return (
        <code
          className={className ? `font-mono text-[13px] ${className}` : "font-mono text-[13px]"}
        >
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-panel px-1.5 py-0.5 font-mono text-[13px] text-ink">
        {children}
      </code>
    );
  },
};
