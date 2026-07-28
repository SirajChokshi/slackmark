import type { ComponentType, ReactElement } from "react";
import { DocsPageView } from "../components/docs-page-view.js";
import { Redirect } from "../components/redirect.js";
import { SiteShell } from "../components/site-shell.js";
import { getDocsStaticPaths, getFirstDocsPage } from "./docs.js";
import type { SitePackageId } from "./site-packages.js";

type DocsSlugPageProps = { readonly slug: string[] };

export function makePlayground(
  packageId: SitePackageId,
  Playground: ComponentType,
): () => Promise<ReactElement> {
  return async function PackagePlaygroundPage(): Promise<ReactElement> {
    return (
      <>
        <title>{packageId}</title>
        <SiteShell packageName={packageId} section="playground">
          <Playground />
        </SiteShell>
      </>
    );
  };
}

export function createDocsIndexPage(packageId: SitePackageId): () => Promise<ReactElement> {
  return async function PackageDocsIndexPage(): Promise<ReactElement> {
    const first = getFirstDocsPage(packageId);
    return (
      <>
        <title>{`Docs · ${packageId}`}</title>
        <Redirect href={`/${packageId}/docs/${first.slug}`} />
      </>
    );
  };
}

export function createDocsSlugPage(
  packageId: SitePackageId,
): ({ slug }: DocsSlugPageProps) => Promise<ReactElement> {
  return async function PackageDocsSlugPage({ slug }: DocsSlugPageProps): Promise<ReactElement> {
    return <DocsPageView packageId={packageId} slugSegments={slug} />;
  };
}

export const getStaticConfig = (): { readonly render: "static" } => ({ render: "static" });

export function createDocsSlugConfig(packageId: SitePackageId): () => {
  readonly render: "static";
  readonly staticPaths: readonly (readonly string[])[];
} {
  return () => ({
    render: "static",
    staticPaths: getDocsStaticPaths(packageId),
  });
}
