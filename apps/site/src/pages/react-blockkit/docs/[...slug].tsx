import type { ReactElement } from "react";
import { DocsPageView } from "../../../components/docs-page-view.js";
import { getDocsStaticPaths } from "../../../lib/docs.js";

interface ReactBlockkitDocsSlugPageProps {
  readonly slug: string[];
}

export default async function ReactBlockkitDocsSlugPage({
  slug,
}: ReactBlockkitDocsSlugPageProps): Promise<ReactElement> {
  return <DocsPageView packageId="react-blockkit" slugSegments={slug} />;
}

export async function getConfig(): Promise<{
  readonly render: "static";
  readonly staticPaths: readonly (readonly string[])[];
}> {
  return {
    render: "static",
    staticPaths: getDocsStaticPaths("react-blockkit"),
  };
}
