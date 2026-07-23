import type { ReactElement, ReactNode } from "react";

export interface SlackPreviewChromeProps {
  readonly children: ReactNode;
}

/** Uses classes from PreviewFrame's injected chrome CSS (no Tailwind in the iframe). */
export function SlackPreviewChrome({ children }: SlackPreviewChromeProps): ReactElement {
  return (
    <article className="slack-message">
      <div aria-hidden="true" className="app-avatar">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="message-body">
        <div className="message-meta">
          <strong>Your App</strong>
          <span className="app-badge">APP</span>
          <span>10:42 AM</span>
        </div>
        {children}
      </div>
    </article>
  );
}
