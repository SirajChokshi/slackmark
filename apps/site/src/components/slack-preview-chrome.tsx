import type { ReactElement, ReactNode } from "react";
import type { BlockKitTheme } from "react-blockkit";

export interface SlackPreviewChromeProps {
  readonly children: ReactNode;
  readonly theme?: BlockKitTheme | undefined;
}

/** Uses classes from PreviewFrame's injected chrome CSS (no Tailwind in the iframe). */
export function SlackPreviewChrome({
  children,
  theme = "light",
}: SlackPreviewChromeProps): ReactElement {
  return (
    <article className="slack-message" data-theme={theme}>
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
