import type { ReactElement } from "react";
import { getDocsPage, getFirstDocsPage } from "../lib/docs.js";
import type { SitePackageId } from "../lib/site-packages.js";
import { DocsLayout } from "./docs-layout.js";
import { mdxComponents } from "./mdx-components.js";
import { SiteShell } from "./site-shell.js";

export interface DocsPageViewProps {
  readonly packageId: SitePackageId;
  readonly slugSegments: readonly string[];
}

export function DocsPageView({ packageId, slugSegments }: DocsPageViewProps): ReactElement {
  const slug = slugSegments.join("/");
  const page = slug === "" ? getFirstDocsPage(packageId) : getDocsPage(packageId, slug);
  if (page === undefined) {
    throw new Error(`Unknown docs page: /${packageId}/docs/${slug}`);
  }

  const Content = page.Component;

  return (
    <>
      <title>
        {page.title} · {packageId}
      </title>
      {page.description !== undefined ? (
        <meta content={page.description} name="description" />
      ) : null}
      <SiteShell packageName={packageId} section="docs">
        <DocsLayout activeSlug={page.slug} packageId={packageId}>
          <Content components={mdxComponents} />
        </DocsLayout>
      </SiteShell>
    </>
  );
}
