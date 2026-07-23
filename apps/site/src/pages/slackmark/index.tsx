import type { ReactElement } from "react";
import { MarkdownPlayground } from "../../components/markdown-playground.js";
import { SiteShell } from "../../components/site-shell.js";

export default async function SlackmarkPlaygroundPage(): Promise<ReactElement> {
  return (
    <>
      <title>slackmark</title>
      <SiteShell packageName="slackmark" section="playground">
        <MarkdownPlayground />
      </SiteShell>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
