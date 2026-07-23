import type { ReactElement } from "react";
import { DocsPage } from "../../components/docs-page.js";
import { SiteShell } from "../../components/site-shell.js";

export default async function ReactBlockkitDocsPage(): Promise<ReactElement> {
  return (
    <>
      <title>Docs · react-blockkit</title>
      <SiteShell packageName="react-blockkit" section="docs">
        <DocsPage packageName="react-blockkit" />
      </SiteShell>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
