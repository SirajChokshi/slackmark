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
  // Written by scripts/generate-llms-markdown.mjs from this page's own MDX.
  const markdownHref = `/${packageId}/docs/${page.slug}.md`;

  return (
    <>
      <title>{`${page.title} · ${packageId}`}</title>
      {page.description !== undefined ? (
        <meta content={page.description} name="description" />
      ) : null}
      <link href={markdownHref} rel="alternate" type="text/markdown" />
      <SiteShell packageName={packageId} section="docs">
        <DocsLayout activeSlug={page.slug} packageId={packageId}>
          {/* For LLMs that were handed this page's HTML: hidden from sight and
              from screen readers, since it is not information a human needs. */}
          <div aria-hidden="true" className="sr-only">
            {`A Markdown version of this page is available at ${markdownHref}.`}
          </div>
          <Content components={mdxComponents} />
        </DocsLayout>
      </SiteShell>
    </>
  );
}
