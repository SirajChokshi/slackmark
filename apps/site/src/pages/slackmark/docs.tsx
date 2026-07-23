import type { ReactElement } from "react";
import { Redirect } from "../../components/redirect.js";
import { getFirstDocsPage } from "../../lib/docs.js";

export default async function SlackmarkDocsIndexPage(): Promise<ReactElement> {
  const first = getFirstDocsPage("slackmark");
  const href = `/slackmark/docs/${first.slug}`;

  return (
    <>
      <title>Docs · slackmark</title>
      <Redirect href={href} />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
