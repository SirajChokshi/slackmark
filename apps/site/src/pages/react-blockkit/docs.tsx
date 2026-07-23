import type { ReactElement } from "react";
import { Redirect } from "../../components/redirect.js";
import { getFirstDocsPage } from "../../lib/docs.js";

export default async function ReactBlockkitDocsIndexPage(): Promise<ReactElement> {
  const first = getFirstDocsPage("react-blockkit");
  const href = `/react-blockkit/docs/${first.slug}`;

  return (
    <>
      <title>Docs · react-blockkit</title>
      <Redirect href={href} />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
