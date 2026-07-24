import type { ComponentType } from "react";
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
  readonly segments: readonly string[];
  readonly title: string;
  readonly order: number;
  readonly description: string | undefined;
  readonly section: string | undefined;
  readonly Component: ComponentType<DocsMdxProps>;
}

interface DocsNavPage {
  readonly title: string;
  readonly slug: string;
  readonly href: string;
  readonly order: number;
}

export interface DocsNavSection {
  readonly id: string;
  readonly title: string | undefined;
  readonly pages: readonly DocsNavPage[];
}

interface MdxModule {
  readonly default: ComponentType<DocsMdxProps>;
  readonly frontmatter?: DocsFrontmatter;
}

const DOC_MODULES = import.meta.glob<MdxModule>("../docs/**/*.mdx", {
  eager: true,
});

const PACKAGE_IDS = new Set<SitePackageId>(["react-blockkit", "slackmark"]);

/** Labels a directory slug cannot express, such as acronyms. */
const SECTION_LABELS: Readonly<Record<string, string>> = {
  reference: "API Reference",
};

/** Directory slug → sentence-case label ("rasterize-content" → "Rasterize content"). */
function kebabToSentenceCase(value: string): string {
  const parts = value
    .split("-")
    .filter((part) => part.length > 0)
    .map((part) => part.toLowerCase());
  const first = parts[0];
  if (first === undefined) {
    return "";
  }
  return [first.charAt(0).toUpperCase() + first.slice(1), ...parts.slice(1)].join(" ");
}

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
  if (packagePart === undefined || !PACKAGE_IDS.has(packagePart as SitePackageId)) {
    return null;
  }
  const segments = parts.slice(1);
  if (segments.length === 0) {
    return null;
  }
  return {
    packageId: packagePart as SitePackageId,
    segments,
  };
}

function comparePages(a: DocsPage, b: DocsPage): number {
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return a.title.localeCompare(b.title);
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
      segments: parsed.segments,
      title: frontmatter.title,
      order: typeof frontmatter.order === "number" ? frontmatter.order : 100,
      description: frontmatter.description,
      section,
      Component: mod.default,
    });
  }

  return pages.toSorted(comparePages);
}

const ALL_DOCS_PAGES = loadDocsPages();

function listDocsPages(packageId: SitePackageId): readonly DocsPage[] {
  return ALL_DOCS_PAGES.filter((page) => page.packageId === packageId);
}

export function getDocsPage(packageId: SitePackageId, slug: string): DocsPage | undefined {
  return ALL_DOCS_PAGES.find((page) => page.packageId === packageId && page.slug === slug);
}

export function getFirstDocsPage(packageId: SitePackageId): DocsPage {
  const first = listDocsPages(packageId)[0];
  if (first === undefined) {
    throw new Error(`No docs pages found for package: ${packageId}`);
  }
  return first;
}

export function getDocsStaticPaths(packageId: SitePackageId): readonly (readonly string[])[] {
  return listDocsPages(packageId).map((page) => page.segments);
}

export function getDocsNav(packageId: SitePackageId): readonly DocsNavSection[] {
  const pages = listDocsPages(packageId);
  const sectionOrder = new Map<string, number>();
  const grouped = new Map<string, DocsPage[]>();

  for (const page of pages) {
    const key = page.section ?? "";
    const bucket = grouped.get(key);
    if (bucket === undefined) {
      grouped.set(key, [page]);
      sectionOrder.set(key, page.order);
    } else {
      bucket.push(page);
      const current = sectionOrder.get(key) ?? page.order;
      sectionOrder.set(key, Math.min(current, page.order));
    }
  }

  const keys = [...grouped.keys()].toSorted((a, b) => {
    const orderA = sectionOrder.get(a) ?? 100;
    const orderB = sectionOrder.get(b) ?? 100;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return a.localeCompare(b);
  });

  return keys.map((key) => {
    const sectionPages = (grouped.get(key) ?? []).toSorted(comparePages);
    return {
      id: key === "" ? "root" : key,
      title: key === "" ? undefined : (SECTION_LABELS[key] ?? kebabToSentenceCase(key)),
      pages: sectionPages.map((page) => ({
        title: page.title,
        slug: page.slug,
        href: `/${packageId}/docs/${page.slug}`,
        order: page.order,
      })),
    };
  });
}
