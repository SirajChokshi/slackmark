import type { ComponentType } from "react";
import {
  compareDocsPages,
  groupDocsPages,
  isDocsPackageId,
  selectFirstDocsPage,
  type DocsSection,
} from "./docs-metadata.js";
import type { SitePackageId } from "./site-packages.js";

interface DocsFrontmatter {
  readonly title: string;
  readonly order?: number;
  readonly description?: string;
}

interface DocsMdxProps {
  readonly components?: Record<string, ComponentType<Record<string, unknown>>>;
}

export interface DocsPage {
  readonly packageId: SitePackageId;
  readonly slug: string;
  readonly href: string;
  readonly segments: readonly string[];
  readonly title: string;
  readonly order: number;
  readonly description: string | undefined;
  readonly section: string | undefined;
  readonly Component: ComponentType<DocsMdxProps>;
}

interface MdxModule {
  readonly default: ComponentType<DocsMdxProps>;
  readonly frontmatter?: DocsFrontmatter;
}

const DOC_MODULES = import.meta.glob<MdxModule>("../docs/**/*.mdx", {
  eager: true,
});

function parseDocPath(filePath: string): {
  readonly packageId: SitePackageId;
  readonly segments: readonly string[];
} | null {
  const marker = "/docs/";
  const markerIndex = filePath.lastIndexOf(marker);
  if (markerIndex < 0) {
    return null;
  }
  const relative = filePath.slice(markerIndex + marker.length);
  if (!relative.endsWith(".mdx")) {
    return null;
  }
  const withoutExt = relative.slice(0, -".mdx".length);
  const parts = withoutExt.split("/").filter((part) => part.length > 0);
  const packagePart = parts[0];
  if (packagePart === undefined || !isDocsPackageId(packagePart)) {
    return null;
  }
  const segments = parts.slice(1);
  if (segments.length === 0) {
    return null;
  }
  return {
    packageId: packagePart,
    segments,
  };
}

function loadDocsPages(): readonly DocsPage[] {
  const pages: DocsPage[] = [];

  for (const [filePath, mod] of Object.entries(DOC_MODULES)) {
    const parsed = parseDocPath(filePath);
    if (parsed === null) {
      continue;
    }
    const frontmatter = mod.frontmatter;
    if (frontmatter === undefined || typeof frontmatter.title !== "string") {
      throw new Error(`Docs page missing required frontmatter.title: ${filePath}`);
    }
    const slug = parsed.segments.join("/");
    const section = parsed.segments.length > 1 ? (parsed.segments[0] as string) : undefined;
    pages.push({
      packageId: parsed.packageId,
      slug,
      href: `/${parsed.packageId}/docs/${slug}`,
      segments: parsed.segments,
      title: frontmatter.title,
      order: typeof frontmatter.order === "number" ? frontmatter.order : 100,
      description: frontmatter.description,
      section,
      Component: mod.default,
    });
  }

  return pages.toSorted(compareDocsPages);
}

const ALL_DOCS_PAGES = loadDocsPages();

function listDocsPages(packageId: SitePackageId): readonly DocsPage[] {
  return ALL_DOCS_PAGES.filter((page) => page.packageId === packageId);
}

export function getDocsPage(packageId: SitePackageId, slug: string): DocsPage | undefined {
  return ALL_DOCS_PAGES.find((page) => page.packageId === packageId && page.slug === slug);
}

export function getFirstDocsPage(packageId: SitePackageId): DocsPage {
  const first = selectFirstDocsPage(listDocsPages(packageId));
  if (first === undefined) {
    throw new Error(`No docs pages found for package: ${packageId}`);
  }
  return first;
}

export function getDocsStaticPaths(packageId: SitePackageId): readonly (readonly string[])[] {
  return listDocsPages(packageId).map((page) => page.segments);
}

export function getDocsNav(packageId: SitePackageId): readonly DocsSection<DocsPage>[] {
  return groupDocsPages(listDocsPages(packageId));
}
