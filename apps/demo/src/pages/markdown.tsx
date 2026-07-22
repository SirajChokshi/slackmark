import type { ReactElement } from "react";
import { MarkdownPlayground } from "../components/markdown-playground.js";
import { SiteShell } from "../components/site-shell.js";

export default async function MarkdownPage(): Promise<ReactElement> {
  return (
    <>
      <title>slackmark</title>
      <SiteShell installCommand="npm i slackmark" packageName="slackmark">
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
