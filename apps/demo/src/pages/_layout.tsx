import "gfm-to-slack-react/styles.css";
import "../styles.css";

import type { ReactElement, ReactNode } from "react";

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps): Promise<ReactElement> {
  return (
    <div className="site-shell">
      <meta
        name="description"
        content="A typed, composable React renderer for Slack Block Kit JSON."
      />
      <meta name="theme-color" content="#f7f7f8" />

      <header className="site-header">
        <a className="brand" href="/" aria-label="Blocksmith home">
          <span className="slack-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span>Blocksmith</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#playground">Playground</a>
          <a href="#details">Details</a>
          <a
            className="header-cta"
            href="https://github.com/SirajChokshi/gfm-to-slack"
            rel="noreferrer"
          >
            View source
          </a>
        </nav>
      </header>

      <main>{children}</main>

      <footer className="site-footer">
        <div className="brand footer-brand">
          <span className="slack-mark slack-mark-small" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span>Blocksmith</span>
        </div>
        <p>Slack-shaped previews, rendered statically with Waku.</p>
      </footer>
    </div>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
