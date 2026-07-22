import type { ReactElement } from "react";
import { Playground } from "../components/playground.js";
import { SiteShell } from "../components/site-shell.js";

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>react-blockkit</title>
      <SiteShell installCommand="npm i react-blockkit" packageName="react-blockkit">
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
