import type { ReactElement } from "react";
import { Playground } from "../components/playground.js";

const FEATURES = [
  {
    accent: "blue",
    eyebrow: "01",
    title: "Typed by Slack",
    body: "Official Block Kit types, plus documented additions that have not landed upstream yet.",
  },
  {
    accent: "green",
    eyebrow: "02",
    title: "Static first",
    body: "The page is prerendered at build time. Only the JSON playground hydrates in the browser.",
  },
  {
    accent: "yellow",
    eyebrow: "03",
    title: "Composable React",
    body: "Use the complete renderer or assemble individual blocks and elements in your own interface.",
  },
] as const;

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>Blocksmith · React previews for Slack Block Kit</title>

      <section className="hero">
        <div className="hero-copy">
          <p className="hero-label">
            <span aria-hidden="true" />
            React renderer for Slack Block Kit
          </p>
          <h1>
            Build the message.
            <br />
            See it in Slack.
          </h1>
          <p className="hero-summary">
            Drop in Block Kit JSON and get a faithful, validated React preview. No workspace round
            trips. No mystery payload errors.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="#playground">
              Try the playground
            </a>
            <a
              className="secondary-button"
              href="https://github.com/SirajChokshi/gfm-to-slack/tree/main/packages/react-renderer"
              rel="noreferrer"
            >
              gfm-to-slack-react
              <span aria-hidden="true">↗</span>
            </a>
          </div>
          <ul className="hero-facts" aria-label="Library highlights">
            <li>
              <span className="fact-dot fact-blue" />
              Strict runtime guards
            </li>
            <li>
              <span className="fact-dot fact-green" />
              Light and dark themes
            </li>
            <li>
              <span className="fact-dot fact-pink" />
              Precompiled StyleX
            </li>
          </ul>
        </div>

        <div className="hero-art" aria-label="Block Kit component stack" role="img">
          <div className="art-grid" aria-hidden="true">
            <div className="floating-card card-section">
              <span className="card-icon card-icon-blue">§</span>
              <div>
                <strong>Section</strong>
                <span>mrkdwn + accessory</span>
              </div>
            </div>
            <div className="floating-card card-actions">
              <span className="card-icon card-icon-green">↗</span>
              <div>
                <strong>Actions</strong>
                <span>buttons + selects</span>
              </div>
            </div>
            <div className="floating-card card-table">
              <span className="card-icon card-icon-yellow">⌗</span>
              <div>
                <strong>Data table</strong>
                <span>sorting + paging</span>
              </div>
            </div>
            <div className="floating-card card-rich">
              <span className="card-icon card-icon-pink">T</span>
              <div>
                <strong>Rich text</strong>
                <span>mentions + lists</span>
              </div>
            </div>
            <div className="art-center">
              <span className="slack-mark slack-mark-large">
                <span />
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        </div>
      </section>

      <div id="playground">
        <Playground />
      </div>

      <section className="details" id="details" aria-labelledby="details-title">
        <div className="details-heading">
          <p className="eyebrow">Small stack, serious fidelity</p>
          <h2 id="details-title">Everything the preview needs. Nothing it does not.</h2>
        </div>
        <div className="feature-grid">
          {FEATURES.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <div className={`feature-number feature-${feature.accent}`}>{feature.eyebrow}</div>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
