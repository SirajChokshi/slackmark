import type { ReactElement } from "react";

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>slackmark — Markdown to Slack Block Kit</title>
      <div className="landing">
        <header className="landing-header">
          <div className="landing-shell landing-nav">
            <a className="landing-brand" href="/" aria-label="slackmark home">
              <span className="landing-mark" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <span>slackmark</span>
            </a>
            <nav className="landing-links" aria-label="Primary navigation">
              <a href="/markdown">Playground</a>
              <a href="https://github.com/SirajChokshi/slackmark">GitHub</a>
              <a href="https://www.npmjs.com/package/slackmark">npm</a>
            </nav>
          </div>
        </header>

        <div className="landing-shell landing-content">
          <section className="landing-hero" aria-labelledby="landing-title">
            <p className="landing-kicker">Markdown for Slack</p>
            <h1 id="landing-title">slackmark</h1>
            <p className="landing-lede">
              Compile extended GitHub Flavored Markdown into Slack Block Kit JSON.
            </p>
            <div className="landing-actions">
              <code className="install-command">
                <span aria-hidden="true">$</span> npm i slackmark
              </code>
              <a className="landing-primary-link" href="/markdown">
                Open the playground <span aria-hidden="true">→</span>
              </a>
            </div>
          </section>

          <section className="landing-example" aria-labelledby="example-heading">
            <div className="example-copy">
              <p className="section-label">Small example</p>
              <h2 id="example-heading">Markdown in. Block Kit out.</h2>
              <p>
                Conversion returns blocks, a plain-text fallback, and structured degradation
                records.
              </p>
            </div>
            <div className="example-code">
              <div className="code-pane">
                <span className="code-label">Markdown</span>
                <pre>
                  <code>{"# Ship status"}</code>
                </pre>
              </div>
              <div className="code-pane">
                <span className="code-label">Block Kit</span>
                <pre>
                  <code>{`[
  {
    "type": "header",
    "text": {
      "type": "plain_text",
      "text": "Ship status"
    },
    "level": 1
  }
]`}</code>
                </pre>
              </div>
            </div>
          </section>

          <section className="landing-tools" aria-labelledby="tools-heading">
            <div className="tools-heading">
              <p className="section-label">Two independent tools</p>
              <h2 id="tools-heading">Use either on its own.</h2>
            </div>
            <div className="tool-grid">
              <article className="tool-card">
                <div className="tool-card-heading">
                  <h3>slackmark</h3>
                  <span>Compiler</span>
                </div>
                <p className="tool-summary">
                  Converts extended GFM—including tables, code, Mermaid charts, math, and
                  admonitions—to Slack Block Kit.
                </p>
                <ul className="tool-details">
                  <li>
                    Structured degradation reports and compatibility profiles; nothing is silently
                    dropped.
                  </li>
                  <li>
                    Mermaid pie and XY charts map to Slack&apos;s native{" "}
                    <code>data_visualization</code> block.
                  </li>
                  <li>ESM-only for Node 20.19+, Bun, Deno, Cloudflare Workers, and browsers.</li>
                </ul>
                <div className="tool-links">
                  <code>npm i slackmark</code>
                  <a href="https://www.npmjs.com/package/slackmark">
                    npm <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </article>

              <article className="tool-card">
                <div className="tool-card-heading">
                  <h3>react-blockkit</h3>
                  <span>React renderer</span>
                </div>
                <p className="tool-summary">
                  Renders any Block Kit JSON in React, styled to measurements taken from
                  Slack&apos;s own Block Kit Builder.
                </p>
                <ul className="tool-details">
                  <li>Visible, bounded fallbacks for unknown and future block shapes.</li>
                  <li>Typed components for message, modal, and home surfaces.</li>
                  <li>Light and dark themes with no required build-time styling plugin.</li>
                </ul>
                <div className="tool-links">
                  <code>npm i react-blockkit</code>
                  <a href="https://www.npmjs.com/package/react-blockkit">
                    npm <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </article>
            </div>
          </section>
        </div>

        <footer className="landing-footer">
          <div className="landing-shell">
            <span>MIT licensed.</span>
            <a href="https://github.com/SirajChokshi/slackmark">
              GitHub <span aria-hidden="true">↗</span>
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
