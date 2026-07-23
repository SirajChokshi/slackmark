import type { ReactElement } from "react";
import { Redirect } from "../components/redirect.js";

export default async function MarkdownRedirectPage(): Promise<ReactElement> {
  return (
    <>
      <title>slackmark</title>
      <Redirect href="/slackmark" />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
