import type { ReactElement, ReactNode } from "react";

export interface ExampleGridProps {
  readonly children: ReactNode;
}

/**
 * Two figures side by side on wide viewports. A/B pairs (light vs dark, one
 * capability preset vs another) only make their point when both are on screen
 * at once; stacked they are two separate figures the reader has to remember.
 */
export function ExampleGrid({ children }: ExampleGridProps): ReactElement {
  return (
    // Figures carry their own mt-4 for standalone use; zero it so gap-4 alone
    // spaces the pair and the container owns the rhythm above the group.
    <div className="mt-4 grid items-start gap-4 lg:grid-cols-2 [&>figure]:mt-0">{children}</div>
  );
}
