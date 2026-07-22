import type { ReactElement } from "react";
import { ChangelogView } from "../components/changelog-view.js";
import { SiteShell } from "../components/site-shell.js";

export default async function ChangelogPage(): Promise<ReactElement> {
  return (
    <>
      <title>Changelog · slackmark & react-blockkit</title>
      <SiteShell mode="docs">
        <ChangelogView />
      </SiteShell>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
