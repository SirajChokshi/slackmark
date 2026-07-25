import type { ReactElement, ReactNode } from "react";

export interface CalloutProps {
  readonly title?: string;
  readonly children: ReactNode;
}

/**
 * A standing note. The posting/retry rules repeat on several pages by design;
 * marking them as a shared callout is what makes the repetition read as one
 * rule restated rather than the same paragraph pasted around.
 */
export function Callout({ title = "Posting rules", children }: CalloutProps): ReactElement {
  return (
    <aside className="mt-4 rounded-lg border border-soft bg-panel/60 px-4 py-3">
      <p className="m-0 text-xs font-bold tracking-wide text-ink uppercase">{title}</p>
      <div className="mt-1 text-base leading-relaxed text-muted [&>p]:mt-2 [&>p:first-child]:mt-0">
        {children}
      </div>
    </aside>
  );
}
