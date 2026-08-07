"use client";

import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { requireSitePackage, type SitePackageId } from "../lib/site-packages.js";
import { siteContainerClass, siteHeaderClass, siteHeaderFadeClass } from "./chrome.js";
import { PackageSwitcher } from "./package-switcher.js";

type SiteSection = "docs" | "playground";

export interface SiteShellProps {
  readonly children: ReactNode;
  readonly packageName: SitePackageId;
  readonly section?: SiteSection;
}

function navLinkClass(active: boolean): string {
  return active
    ? "text-[13px] font-semibold text-ink"
    : "text-[13px] font-medium text-muted hover:text-ink";
}

export function SiteShell({
  children,
  packageName,
  section = "playground",
}: SiteShellProps): ReactElement {
  const [copied, setCopied] = useState(false);
  const meta = requireSitePackage(packageName);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, 1600);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copied]);

  return (
    <div className="min-h-screen bg-white text-ink">
      <header className={siteHeaderClass}>
        <div className={`${siteContainerClass} flex items-center justify-between gap-4`}>
          <div className="flex min-w-0 items-center gap-5">
            <PackageSwitcher packageId={packageName} />
            <nav aria-label={`${meta.label} pages`} className="flex items-center gap-3.5">
              <a
                aria-current={section === "playground" ? "page" : undefined}
                className={navLinkClass(section === "playground")}
                href={meta.href}
              >
                Playground
              </a>
              <a
                aria-current={section === "docs" ? "page" : undefined}
                className={navLinkClass(section === "docs")}
                href={meta.docsHref}
              >
                Docs
              </a>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <a
              className="text-[13px] font-medium text-muted hover:text-ink"
              href={meta.changelogUrl}
              rel="noreferrer"
              target="_blank"
            >
              Changelog
            </a>
            <a
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"
              href={meta.githubUrl}
              rel="noreferrer"
              target="_blank"
            >
              {/* Official GitHub mark: https://github.com/primer/octicons/blob/main/icons/mark-github-16.svg */}
              <svg
                aria-hidden="true"
                fill="currentColor"
                focusable="false"
                height="16"
                viewBox="0 0 16 16"
                width="16"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
              </svg>
              GitHub
            </a>
          </div>
        </div>
        <div aria-hidden="true" className={siteHeaderFadeClass} />
      </header>

      {section === "playground" ? (
        <section
          aria-label={`${meta.label} overview`}
          className={`${siteContainerClass} flex flex-col gap-[18px] pt-8 pb-16`}
        >
          <h1 className="font-display m-0 text-[clamp(2.4rem,5vw,3.6rem)] font-[650] leading-none tracking-tight text-ink">
            {meta.label}
          </h1>
          <div className="inline-flex w-fit max-w-full self-start overflow-hidden rounded-lg border border-soft bg-panel text-ink">
            <div className="flex min-w-0 items-center gap-2 px-3.5 py-2.5">
              <span
                aria-hidden="true"
                className="shrink-0 select-none font-mono text-[13px] text-[#b0afb4]"
              >
                $
              </span>
              <code className="overflow-hidden font-mono text-[13px] tracking-tight text-ellipsis whitespace-nowrap">
                {meta.installCommand}
              </code>
            </div>
            <button
              aria-label={copied ? "Copied" : `Copy ${meta.installCommand}`}
              className={
                copied
                  ? "grid w-[42px] shrink-0 place-items-center border-0 border-l border-soft bg-transparent text-[#176b49]"
                  : "grid w-[42px] shrink-0 cursor-pointer place-items-center border-0 border-l border-soft bg-transparent text-muted hover:bg-[#eeedf0] hover:text-ink"
              }
              onClick={() => {
                void (async () => {
                  await navigator.clipboard.writeText(meta.installCommand);
                  setCopied(true);
                })();
              }}
              type="button"
            >
              <HugeiconsIcon
                altIcon={Tick02Icon}
                color="currentColor"
                icon={Copy01Icon}
                showAlt={copied}
                size={16}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </section>
      ) : null}

      <div className={`${siteContainerClass} min-w-0`}>{children}</div>
    </div>
  );
}
