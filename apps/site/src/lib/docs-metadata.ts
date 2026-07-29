export const DOCS_PACKAGES = [
  {
    id: "slackmark",
    blurb: "Compile Markdown — CommonMark and GFM plus Slack extensions — to Slack Block Kit JSON.",
  },
  {
    id: "react-blockkit",
    blurb: "Render Slack Block Kit JSON in React, the way Slack renders it.",
  },
] as const;

export type DocsPackageId = (typeof DOCS_PACKAGES)[number]["id"];

interface DocsPageMetadata {
  readonly order: number;
  readonly section: string | undefined;
  readonly title: string;
}

export interface DocsSection<Page extends DocsPageMetadata> {
  readonly id: string;
  readonly title: string | undefined;
  readonly pages: readonly Page[];
}

const SECTION_LABELS: Readonly<Record<string, string>> = {
  reference: "API Reference",
};

export function isDocsPackageId(value: string): value is DocsPackageId {
  return DOCS_PACKAGES.some((pkg) => pkg.id === value);
}

export function compareDocsPages(a: DocsPageMetadata, b: DocsPageMetadata): number {
  return a.order - b.order || a.title.localeCompare(b.title);
}

export function selectFirstDocsPage<Page extends DocsPageMetadata>(
  pages: readonly Page[],
): Page | undefined {
  return pages.toSorted(compareDocsPages)[0];
}

/** Directory slug → sentence-case label ("rasterize-content" → "Rasterize content"). */
function sectionTitle(section: string): string {
  const known = SECTION_LABELS[section];
  if (known !== undefined) {
    return known;
  }
  const [first = "", ...rest] = section.split("-");
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(" ");
}

export function groupDocsPages<Page extends DocsPageMetadata>(
  pages: readonly Page[],
): readonly DocsSection<Page>[] {
  const sections = new Map<string, { readonly order: number; readonly pages: Page[] }>();

  for (const page of pages.toSorted(compareDocsPages)) {
    const key = page.section ?? "";
    const section = sections.get(key);
    if (section === undefined) {
      sections.set(key, { order: page.order, pages: [page] });
    } else {
      section.pages.push(page);
    }
  }

  return [...sections]
    .toSorted(([a, left], [b, right]) => left.order - right.order || a.localeCompare(b))
    .map(([id, section]) => ({
      id: id === "" ? "root" : id,
      title: id === "" ? undefined : sectionTitle(id),
      pages: section.pages,
    }));
}
