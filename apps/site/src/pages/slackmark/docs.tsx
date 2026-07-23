import type { ReactElement } from "react";
import { DocsPage } from "../../components/docs-page.js";
import { SiteShell } from "../../components/site-shell.js";

export default async function SlackmarkDocsPage(): Promise<ReactElement> {
  return (
    <>
      <title>Docs · slackmark</title>
      <SiteShell packageName="slackmark" section="docs">
        <DocsPage packageName="slackmark" />
      </SiteShell>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
