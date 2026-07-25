import type { ReactElement, ReactNode } from "react";
import { getDocsNav } from "../lib/docs.js";
import type { SitePackageId } from "../lib/site-packages.js";
import { docsLayoutGridClass, docsSidebarClass } from "./chrome.js";

export interface DocsLayoutProps {
  readonly packageId: SitePackageId;
  readonly activeSlug: string;
  readonly children: ReactNode;
}

function navLinkClass(active: boolean): string {
  // Mobile/desktop: text-sm (14px). md–<lg: text-xs (12px) + tighter px for the
  // 176px column from #74. Same font-medium in both states avoids weight-driven
  // layout shift; active is color + bg-panel only. py-1 is a touch tighter than
  // the prior py-1.5 while keeping a usable hit area. lg+ restores text-sm / px-2.5.
  return active
    ? "block break-words rounded-md bg-panel px-2.5 py-1 text-sm leading-normal font-medium text-ink md:px-2 md:text-xs md:leading-snug lg:px-2.5 lg:text-sm lg:leading-normal"
    : "block break-words rounded-md px-2.5 py-1 text-sm leading-normal font-medium text-muted hover:bg-panel/70 hover:text-ink md:px-2 md:text-xs md:leading-snug lg:px-2.5 lg:text-sm lg:leading-normal";
}

function DocsNavList({
  packageId,
  activeSlug,
}: {
  readonly packageId: SitePackageId;
  readonly activeSlug: string;
}): ReactElement {
  const sections = getDocsNav(packageId);

  return (
    <nav aria-label="Documentation" className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.id}>
          {section.title !== undefined ? (
            <p className="m-0 mb-1 break-words px-2.5 text-xs leading-normal font-medium tracking-wider text-muted uppercase md:px-2 md:leading-snug lg:px-2.5 lg:leading-normal">
              {section.title}
            </p>
          ) : null}
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {section.pages.map((page) => {
              const active = page.slug === activeSlug;
              return (
                <li key={page.slug} className="m-0 p-0">
                  <a
                    aria-current={active ? "page" : undefined}
                    className={navLinkClass(active)}
                    href={page.href}
                  >
                    {page.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function DocsLayout({ packageId, activeSlug, children }: DocsLayoutProps): ReactElement {
  return (
    <div className={docsLayoutGridClass}>
      <aside className={docsSidebarClass}>
        <details className="group md:hidden">
          <summary className="cursor-pointer list-none select-none text-sm font-semibold text-ink marker:content-none [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1.5">
              On this package
              {/* ArrowDown01Icon path, inlined because @hugeicons/react does not
                  resolve in the RSC server environment this layout renders in. */}
              <svg
                aria-hidden="true"
                className="shrink-0 text-muted transition-transform duration-150 group-open:-rotate-180"
                fill="none"
                height={14}
                viewBox="0 0 24 24"
                width={14}
              >
                <path
                  d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                />
              </svg>
            </span>
          </summary>
          <div className="mt-3 border-t border-soft pt-3">
            <DocsNavList activeSlug={activeSlug} packageId={packageId} />
          </div>
        </details>
        <div className="hidden md:block">
          <DocsNavList activeSlug={activeSlug} packageId={packageId} />
        </div>
      </aside>
      {/* Scroll buffer so the last block can sit near mid-viewport. */}
      <article className="docs-mdx min-w-0 max-w-2xl pb-[max(5rem,30svh)] md:pb-[max(8rem,45svh)]">
        {children}
      </article>
    </div>
  );
}
