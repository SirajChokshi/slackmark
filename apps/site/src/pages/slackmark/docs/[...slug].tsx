import type { ReactElement } from "react";
import { DocsPageView } from "../../../components/docs-page-view.js";
import { getDocsStaticPaths } from "../../../lib/docs.js";

interface SlackmarkDocsSlugPageProps {
  readonly slug: string[];
}

export default async function SlackmarkDocsSlugPage({
  slug,
}: SlackmarkDocsSlugPageProps): Promise<ReactElement> {
  return <DocsPageView packageId="slackmark" slugSegments={slug} />;
}

export async function getConfig(): Promise<{
  readonly render: "static";
  readonly staticPaths: readonly (readonly string[])[];
}> {
  return {
    render: "static",
    staticPaths: getDocsStaticPaths("slackmark"),
  };
}
