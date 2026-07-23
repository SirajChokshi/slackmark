import type { ReactElement } from "react";
import { Playground } from "../../components/playground.js";
import { SiteShell } from "../../components/site-shell.js";

export default async function ReactBlockkitPlaygroundPage(): Promise<ReactElement> {
  return (
    <>
      <title>react-blockkit</title>
      <SiteShell packageName="react-blockkit" section="playground">
        <Playground />
      </SiteShell>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
